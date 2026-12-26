/**
 * Dashboard service — the dashboard pages call these functions only.
 *
 * - When `VITE_API_URL` is set, the Laravel API answers
 *   (`GET /api/dashboard?branch_id=`, `GET /api/notifications`,
 *   `POST /notifications/read`) and the snake_case responses are mapped
 *   to the camelCase shapes the pages render. The server already strips
 *   prices/costs for kitchen staff (spec §3.2); the mappers keep the same
 *   stripping as a UX layer, so the page shape is identical in both modes.
 * - Otherwise the mock implementation answers from the frozen mock data,
 *   so the frontend works with zero backend for development and demos.
 *
 *   getOwnerDashboard(branchId | 'all')
 *   getManagerDashboard(branchId)
 *   getKeeperDashboard(branchId)
 *   getKitchenDashboard(branchId)
 *   getNotifications(branchId | 'all')
 *   markNotificationRead(id) / markAllNotificationsRead(branchId)
 *   searchAll(query, branchId | 'all') — the top-bar global search
 *     (`GET /api/search`); the server resolves the branch scope and
 *     strips prices for kitchen staff, like the dashboard endpoint.
 */
import { API_URL, apiRequest } from './api/client.js';
import {
  BRANCH_ALL,
  MOCK_BATCHES,
  MOCK_INSIGHTS,
  MOCK_MATERIALS,
  MOCK_MENU_ITEMS,
  MOCK_NOTIFICATIONS,
  MOCK_PURCHASE_ORDERS,
  MOCK_STOCK_COUNTS,
  MOCK_SUPPLIERS,
  MOCK_WASTE_RECORDS,
  WASTE_REASONS,
} from './mockDashboardData.js';
import { MOCK_BRANCHES } from './mockData.js';
import {
  batchStatus,
  daysUntil,
  formatEGP,
  inventoryValue,
  isBelowPar,
  materialStock,
  wasteByReason,
  wasteTotal,
} from '../utils/dashboard.js';

const NOTIFICATIONS_READ_KEY = 'waffer.notifications.read';
const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));

const inBranch = (branchId) => (item) => branchId === BRANCH_ALL || item.branchId === branchId;
const batchesIn = (branchId) => MOCK_BATCHES.filter(inBranch(branchId));
const wasteIn = (branchId) => MOCK_WASTE_RECORDS.filter(inBranch(branchId));

function readIds(key) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '[]');
  } catch {
    return [];
  }
}
function writeIds(key, ids) {
  try {
    localStorage.setItem(key, JSON.stringify(ids));
  } catch {
    /* ignore */
  }
}

const materialById = (id) => MOCK_MATERIALS.find((m) => m.id === id);
const wasteReasonLabel = (reasonId) =>
  Object.values(WASTE_REASONS).find((r) => r.id === reasonId)?.label ?? reasonId;
const supplierById = (id) => MOCK_SUPPLIERS.find((s) => s.id === id);
const branchById = (id) => MOCK_BRANCHES.find((b) => b.id === id);

function expiringBatches(branchId, withinDays = 14) {
  return batchesIn(branchId)
    .filter((b) => {
      const left = daysUntil(b.expiryDate);
      return left >= 0 && left <= withinDays;
    })
    .sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate))
    .map((b) => ({ ...b, material: materialById(b.materialId), daysLeft: daysUntil(b.expiryDate), status: batchStatus(b) }));
}

function lowStockMaterials(branchId) {
  const batches = batchesIn(branchId);
  return MOCK_MATERIALS.filter((m) => batches.some((b) => b.materialId === m.id) && isBelowPar(m, batches)).map((m) => ({
    ...m,
    stock: materialStock(m.id, batches),
  }));
}

function pendingReceipts(branchId) {
  return MOCK_PURCHASE_ORDERS.filter((po) => inBranch(branchId)(po) && po.status !== 'received').map((po) => ({
    ...po,
    supplier: supplierById(po.supplierId),
    branchName: branchById(po.branchId)?.name,
  }));
}

function countsToApprove(branchId) {
  return MOCK_STOCK_COUNTS.filter((c) => inBranch(branchId)(c) && c.status === 'pending_approval');
}

async function getOwnerDashboardMock(branchId = BRANCH_ALL) {
  await delay();
  const batches = batchesIn(branchId);
  const waste = wasteIn(branchId);
  const byReason = wasteByReason(waste, WASTE_REASONS);
  const comparison = MOCK_BRANCHES.map((branch) => {
    const bBatches = batchesIn(branch.id);
    const bWaste = wasteIn(branch.id);
    return {
      branchId: branch.id,
      branchName: branch.name,
      inventoryValue: inventoryValue(bBatches),
      wasteCost: wasteTotal(bWaste),
      wasteRecords: bWaste.length,
      lowStock: lowStockMaterials(branch.id).length,
      expiring: expiringBatches(branch.id, 7).length,
    };
  });
  const topWasted = Object.entries(
    waste.reduce((acc, r) => {
      acc[r.materialId] = (acc[r.materialId] ?? 0) + r.qty * r.unitCost;
      return acc;
    }, {}),
  )
    .map(([materialId, cost]) => ({ material: materialById(materialId), cost }))
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 5);
  return {
    branchId,
    inventoryValue: inventoryValue(batches),
    wasteCost: wasteTotal(waste),
    wasteRecords: waste.length,
    wasteByReason: byReason,
    branchComparison: comparison,
    topWasted,
    pendingReviews: waste.filter((r) => r.status === 'pending').length,
    pendingCounts: countsToApprove(branchId).length,
    insights: MOCK_INSIGHTS,
  };
}

async function getManagerDashboardMock(branchId) {
  await delay();
  const batches = batchesIn(branchId);
  const expiring = expiringBatches(branchId, 14);
  const receipts = pendingReceipts(branchId);
  const counts = countsToApprove(branchId);
  const lowStock = lowStockMaterials(branchId);
  const waste = wasteIn(branchId);
  return {
    branchId,
    branchName: branchById(branchId)?.name,
    neededToday: { expiring, receipts, counts, lowStock },
    wasteCost: wasteTotal(waste),
    inventoryValue: inventoryValue(batches),
    pendingReviews: waste.filter((r) => r.status === 'pending'),
    recentWaste: [...waste].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5).map((r) => ({
      ...r,
      material: materialById(r.materialId),
      reasonLabel: wasteReasonLabel(r.reason),
    })),
  };
}

async function getKeeperDashboardMock(branchId) {
  await delay();
  const batches = batchesIn(branchId);
  return {
    branchId,
    branchName: branchById(branchId)?.name,
    pendingReceipts: pendingReceipts(branchId),
    lowStock: lowStockMaterials(branchId),
    expiring: expiringBatches(branchId, 14),
    inventoryValue: inventoryValue(batches),
    materialsCount: new Set(batches.map((b) => b.materialId)).size,
    batchesCount: batches.length,
  };
}

async function getKitchenDashboardMock(branchId) {
  await delay();
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const waste = wasteIn(branchId);
  const todayWaste = waste.filter((r) => new Date(r.date) >= today);
  // Kitchen staff never see prices/costs (spec §3.2): the service strips
  // unitCost and returns no money totals for this role.
  return {
    branchId,
    branchName: branchById(branchId)?.name,
    todayWaste: todayWaste.map((r) => {
      const { unitCost: _ignored, ...safe } = r;
      return {
        ...safe,
        material: materialById(r.materialId),
        reasonLabel: wasteReasonLabel(r.reason),
      };
    }),
    expiringSoon: expiringBatches(branchId, 7),
    menuItems: MOCK_MENU_ITEMS.map((d) => ({ id: d.id, name: d.name, category: d.category })),
  };
}

async function getNotificationsMock(branchId = BRANCH_ALL) {
  await delay(200);
  const read = new Set(readIds(NOTIFICATIONS_READ_KEY));
  return MOCK_NOTIFICATIONS.filter(inBranch(branchId))
    .map((n) => ({ ...n, read: read.has(n.id), branchName: branchById(n.branchId)?.name }))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

async function markNotificationReadMock(id) {
  const read = new Set(readIds(NOTIFICATIONS_READ_KEY));
  read.add(id);
  writeIds(NOTIFICATIONS_READ_KEY, [...read]);
}

async function markAllNotificationsReadMock(branchId = BRANCH_ALL) {
  const read = new Set(readIds(NOTIFICATIONS_READ_KEY));
  MOCK_NOTIFICATIONS.filter(inBranch(branchId)).forEach((n) => read.add(n.id));
  writeIds(NOTIFICATIONS_READ_KEY, [...read]);
}

/** Map one API batch row to the shape the dashboards render. */
function mapBatch(b) {
  return {
    id: b.id,
    material: {
      id: b.material?.id ?? '',
      name: b.material?.name ?? '',
      baseUnit: b.material?.base_unit ?? '',
    },
    qtyRemaining: Number(b.qty_remaining ?? 0),
    expiryDate: b.expiry_date ?? null,
    daysLeft: b.days_left ?? null,
    status: b.status ?? 'ok',
  };
}

/** Map one API waste row to the shape the dashboards render. */
function mapWasteRow(r) {
  // Money lists are flat; the kitchen list nests the name under `material`.
  // Dish waste arrives already grouped server-side as one event row.
  const name = r.ingredient_name ?? r.material?.name ?? '';
  const dishQty = r.dish_qty !== null && r.dish_qty !== undefined ? Number(r.dish_qty) : null;
  return {
    id: r.id,
    branchId: r.branch_id,
    material: {
      id: r.ingredient_id ?? r.material?.id ?? '',
      name,
      baseUnit: r.base_unit ?? r.material?.base_unit ?? '',
    },
    materialId: r.ingredient_id ?? r.material?.id ?? '',
    displayName: r.group_id && r.menu_item_name ? `${dishQty} × ${r.menu_item_name}` : name,
    reason: r.reason_id,
    reasonLabel: r.reason_label ?? '',
    qty: Number(r.qty ?? 0),
    unitCost: Number(r.unit_cost ?? 0),
    grossValue: r.gross_value !== null && r.gross_value !== undefined ? Number(r.gross_value) : null,
    linesCount: Number(r.lines_count ?? 1),
    recordedBy: r.recorded_by ?? '',
    date: r.date ?? null,
    status: r.status,
    menuItemId: r.menu_item_id ?? null,
    menuItemName: r.menu_item_name ?? null,
    dishQty,
    groupId: r.group_id ?? null,
  };
}

function mapReceipt(po) {
  return {
    id: po.id,
    number: po.number,
    supplier: { id: po.supplier?.id ?? '', name: po.supplier?.name ?? '' },
    branchName: po.branch_name ?? '',
    status: po.status,
    items: (po.items ?? []).map((it) => ({ materialId: it.ingredient_id, qty: Number(it.qty ?? 0) })),
  };
}

function mapLowStock(m) {
  return {
    id: m.material?.id ?? '',
    name: m.material?.name ?? '',
    category: m.material?.category ?? '',
    baseUnit: m.material?.base_unit ?? '',
    parLevel: Number(m.material?.par_level ?? 0),
    stock: Number(m.stock ?? 0),
  };
}

async function getOwnerDashboardApi(branchId = BRANCH_ALL) {
  const { dashboard: d } = await apiRequest({
    method: 'get',
    url: '/api/dashboard',
    params: { branch_id: branchId },
  });
  return {
    branchId: d.branch_id ?? BRANCH_ALL,
    inventoryValue: Number(d.inventory_value ?? 0),
    wasteCost: Number(d.waste_cost ?? 0),
    wasteRecords: Number(d.waste_records ?? 0),
    wasteByReason: (d.waste_by_reason ?? []).map((r) => ({
      reason: r.reason_id,
      label: r.label,
      cost: Number(r.cost),
      pct: Number(r.pct),
    })),
    branchComparison: (d.branch_comparison ?? []).map((row) => ({
      branchId: row.branch_id,
      branchName: row.branch_name,
      inventoryValue: Number(row.inventory_value ?? 0),
      wasteCost: Number(row.waste_cost ?? 0),
      wasteRecords: Number(row.waste_records ?? 0),
      lowStock: Number(row.low_stock ?? 0),
      expiring: Number(row.expiring ?? 0),
    })),
    topWasted: (d.top_wasted ?? []).map((t) => ({
      material: { id: t.material?.id ?? '', name: t.material?.name ?? '', category: t.material?.category ?? '' },
      cost: Number(t.cost ?? 0),
    })),
    pendingReviews: Number(d.pending_reviews ?? 0),
    pendingCounts: Number(d.pending_counts ?? 0),
    insights: (d.insights ?? []).map((i) => ({ id: i.id, severity: i.severity, title: i.title, body: i.body })),
  };
}

async function getManagerDashboardApi(branchId) {
  const { dashboard: d } = await apiRequest({
    method: 'get',
    url: '/api/dashboard',
    params: { branch_id: branchId },
  });
  return {
    branchId: d.branch_id ?? branchId,
    branchName: d.branch_name ?? '',
    neededToday: {
      expiring: (d.expiring ?? []).map(mapBatch),
      receipts: (d.pending_receipts ?? []).map(mapReceipt),
      counts: (d.counts_to_approve ?? []).map((c) => ({
        id: c.id,
        number: c.number,
        itemsCount: Number(c.items_count ?? 0),
        totalDiffKg: Number(c.total_diff_kg ?? 0),
      })),
      lowStock: (d.low_stock ?? []).map(mapLowStock),
    },
    wasteCost: Number(d.waste_cost ?? 0),
    inventoryValue: Number(d.inventory_value ?? 0),
    pendingReviews: (d.pending_reviews_list ?? []).map(mapWasteRow),
    recentWaste: (d.recent_waste ?? []).map(mapWasteRow),
  };
}

async function getKeeperDashboardApi(branchId) {
  const { dashboard: d } = await apiRequest({
    method: 'get',
    url: '/api/dashboard',
    params: { branch_id: branchId },
  });
  return {
    branchId: d.branch_id ?? branchId,
    branchName: d.branch_name ?? '',
    pendingReceipts: (d.pending_receipts ?? []).map(mapReceipt),
    lowStock: (d.low_stock ?? []).map(mapLowStock),
    expiring: (d.expiring ?? []).map(mapBatch),
    inventoryValue: Number(d.inventory_value ?? 0),
    materialsCount: Number(d.materials_count ?? 0),
    batchesCount: Number(d.batches_count ?? 0),
  };
}

async function getKitchenDashboardApi(branchId) {
  const { dashboard: d } = await apiRequest({
    method: 'get',
    url: '/api/dashboard',
    params: { branch_id: branchId },
  });
  return {
    branchId: d.branch_id ?? branchId,
    branchName: d.branch_name ?? '',
    todayWaste: (d.today_waste ?? []).map((r) => {
      const row = mapWasteRow(r);
      // Kitchen never receives money fields from the server; make sure
      // the shape carries no cost even if the payload ever did.
      delete row.unitCost;
      delete row.grossValue;
      return row;
    }),
    expiringSoon: (d.expiring_soon ?? []).map(mapBatch),
    menuItems: (d.menu_items ?? []).map((m) => ({ id: m.id, name: m.name, category: m.category })),
  };
}

async function getNotificationsApi(branchId = BRANCH_ALL) {
  const data = await apiRequest({
    method: 'get',
    url: '/api/notifications',
    params: { branch_id: branchId },
  });
  return (data.notifications ?? []).map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    body: n.body,
    link: n.link,
    branchId: n.branch_id,
    branchName: n.branch_name ?? '',
    createdAt: n.created_at,
    read: n.read_at !== null && n.read_at !== undefined,
  }));
}

async function markNotificationReadApi(id) {
  await apiRequest(
    { method: 'post', url: '/api/notifications/read', data: { id } },
    { needsCsrf: true },
  );
}

async function markAllNotificationsReadApi(branchId = BRANCH_ALL) {
  await apiRequest(
    {
      method: 'post',
      url: '/api/notifications/read',
      params: { branch_id: branchId },
      data: { all: true },
    },
    { needsCsrf: true },
  );
}

export async function getOwnerDashboard(branchId = BRANCH_ALL) {
  return API_URL ? getOwnerDashboardApi(branchId) : getOwnerDashboardMock(branchId);
}

export async function getManagerDashboard(branchId) {
  return API_URL ? getManagerDashboardApi(branchId) : getManagerDashboardMock(branchId);
}

export async function getKeeperDashboard(branchId) {
  return API_URL ? getKeeperDashboardApi(branchId) : getKeeperDashboardMock(branchId);
}

export async function getKitchenDashboard(branchId) {
  return API_URL ? getKitchenDashboardApi(branchId) : getKitchenDashboardMock(branchId);
}

export async function getNotifications(branchId = BRANCH_ALL) {
  return API_URL ? getNotificationsApi(branchId) : getNotificationsMock(branchId);
}

export async function markNotificationRead(id) {
  return API_URL ? markNotificationReadApi(id) : markNotificationReadMock(id);
}

export async function markAllNotificationsRead(branchId = BRANCH_ALL) {
  return API_URL ? markAllNotificationsReadApi(branchId) : markAllNotificationsReadMock(branchId);
}

async function searchAllApi(query, branchId = BRANCH_ALL) {
  const data = await apiRequest({
    method: 'get',
    url: '/api/search',
    params: { q: query, branch_id: branchId },
  });
  return {
    materials: (data.materials ?? []).map((m) => ({
      id: m.id,
      name: m.name,
      category: m.category ?? '',
      baseUnit: m.base_unit ?? '',
      parLevel: Number(m.par_level ?? 0),
      stock: Number(m.stock ?? 0),
    })),
    suppliers: (data.suppliers ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      phone: s.phone ?? '',
    })),
    menuItems: (data.menuItems ?? []).map((d) => ({
      id: d.id,
      name: d.name,
      category: d.category ?? '',
      // Kitchen staff receive no price key from the server; keep the
      // shape honest instead of inventing a 0.
      ...(d.price !== undefined && d.price !== null ? { price: Number(d.price) } : {}),
    })),
  };
}

async function searchAllMock(query, branchId = BRANCH_ALL) {
  await delay(200);
  const q = query.trim();
  if (q.length < 2) return { materials: [], suppliers: [], menuItems: [] };
  const match = (text) => text.includes(q);
  const batches = batchesIn(branchId);
  return {
    materials: MOCK_MATERIALS.filter((m) => match(m.name) || match(m.category))
      .filter((m) => batches.some((b) => b.materialId === m.id))
      .map((m) => ({ ...m, stock: materialStock(m.id, batches) })),
    suppliers: MOCK_SUPPLIERS.filter((s) => match(s.name)),
    menuItems: MOCK_MENU_ITEMS.filter((d) => match(d.name) || match(d.category)),
  };
}

export async function searchAll(query, branchId = BRANCH_ALL) {
  return API_URL ? searchAllApi(query, branchId) : searchAllMock(query, branchId);
}

export { formatEGP };
