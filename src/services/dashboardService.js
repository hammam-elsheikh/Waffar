/**
 * Dashboard service — MOCK implementation (frontend-only phase).
 * Same pattern as authService: pages call these functions only, so moving to
 * the Laravel API means rewriting THIS file. All functions are async with a
 * small delay to mimic the network.
 *
 *   getOwnerDashboard(branchId | 'all')
 *   getManagerDashboard(branchId)
 *   getKeeperDashboard(branchId)
 *   getKitchenDashboard(branchId)
 *   getNotifications(branchId | 'all')
 *   markNotificationRead(id) / markAllNotificationsRead(branchId)
 *   searchAll(query, branchId | 'all')
 */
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

export async function getOwnerDashboard(branchId = BRANCH_ALL) {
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

export async function getManagerDashboard(branchId) {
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

export async function getKeeperDashboard(branchId) {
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

export async function getKitchenDashboard(branchId) {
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

export async function getNotifications(branchId = BRANCH_ALL) {
  await delay(200);
  const read = new Set(readIds(NOTIFICATIONS_READ_KEY));
  return MOCK_NOTIFICATIONS.filter(inBranch(branchId))
    .map((n) => ({ ...n, read: read.has(n.id), branchName: branchById(n.branchId)?.name }))
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

export async function markNotificationRead(id) {
  const read = new Set(readIds(NOTIFICATIONS_READ_KEY));
  read.add(id);
  writeIds(NOTIFICATIONS_READ_KEY, [...read]);
}

export async function markAllNotificationsRead(branchId = BRANCH_ALL) {
  const read = new Set(readIds(NOTIFICATIONS_READ_KEY));
  MOCK_NOTIFICATIONS.filter(inBranch(branchId)).forEach((n) => read.add(n.id));
  writeIds(NOTIFICATIONS_READ_KEY, [...read]);
}

export async function searchAll(query, branchId = BRANCH_ALL) {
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

export { formatEGP };
