/**
 * Waste service — the Waste pages call these functions only.
 *
 * - When `VITE_API_URL` is set, the Laravel API answers
 *   (`GET /waste`, `POST /waste`, `POST /waste/:id/approve|reject`,
 *   `GET /waste-reasons`) and the snake_case response is mapped to the
 *   camelCase shape the pages render. The server already strips
 *   prices/costs for kitchen staff (spec §3.2); the mapper keeps the same
 *   stripping as a UX layer, so the page shape is identical in both modes.
 * - Otherwise the mock implementation answers from an in-memory store
 *   (localStorage-backed, seeded from the frozen mock constants), so the
 *   frontend works with zero backend for development and demos.
 *
 * The request never carries a price: the server derives the unit cost from
 * FEFO, and the mock derives it from the material's unit cost.
 */
import { API_URL, apiRequest } from './api/client.js';
import {
  BRANCH_ALL,
  MOCK_MATERIALS,
  MOCK_RECIPES,
  MOCK_WASTE_RECORDS,
  WASTE_REASONS,
} from './mockDashboardData.js';
import { MOCK_BRANCHES } from './mockData.js';
import { WASTE_AUTO_APPROVE_LIMIT, WASTE_STATUS_META } from '../utils/dashboard.js';
import { canSeeFinancials } from '../utils/permissions.js';

const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));

const WASTE_KEY = 'waffer.mock.waste';

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(WASTE_KEY)) ?? null;
  } catch {
    return null;
  }
}

function writeStore(records) {
  try {
    localStorage.setItem(WASTE_KEY, JSON.stringify(records));
  } catch {
    /* ignore: the data just will not persist */
  }
}

const branchById = (id) => MOCK_BRANCHES.find((b) => b.id === id);
const materialById = (id) => MOCK_MATERIALS.find((m) => m.id === id);
const reasonLabel = (reasonId) => Object.values(WASTE_REASONS).find((r) => r.id === reasonId)?.label ?? reasonId;

/** Shape the pages render (mock seed records already look like this). */
function toPageRecord(r, showMoney) {
  const isDish = Boolean(r.groupId);
  const base = {
    id: r.id,
    branchId: r.branchId,
    branchName: branchById(r.branchId)?.name ?? '',
    ingredientId: r.materialId,
    ingredientName: materialById(r.materialId)?.name ?? r.materialId,
    baseUnit: materialById(r.materialId)?.baseUnit ?? '',
    reasonId: r.reason,
    reasonLabel: reasonLabel(r.reason),
    qty: Number(r.qty),
    status: r.status,
    statusLabel: WASTE_STATUS_META[r.status]?.label ?? r.status,
    recordedBy: r.recordedBy,
    reviewedBy: r.reviewedBy ?? null,
    reviewedAt: r.reviewedAt ?? null,
    reviewNotes: r.reviewNotes ?? null,
    deductedAt: r.deductedAt ?? null,
    notes: r.notes ?? null,
    createdAt: r.date,
    isDish,
    groupId: r.groupId ?? null,
    menuItemId: r.menuItemId ?? null,
    menuItemName: r.menuItemName ?? null,
    dishQty: r.dishQty !== null && r.dishQty !== undefined ? Number(r.dishQty) : null,
    displayName: isDish ? `${r.dishQty} × ${r.menuItemName}` : materialById(r.materialId)?.name ?? r.materialId,
  };
  // Kitchen: quantities only, never prices — same as the inventory service.
  return showMoney
    ? { ...base, unitCost: Number(r.unitCost), grossValue: Number(r.qty) * Number(r.unitCost) }
    : base;
}

function getMockRecords() {
  let records = readStore();
  if (!records) {
    records = MOCK_WASTE_RECORDS.map((r) => ({ ...r }));
    writeStore(records);
  }
  return records;
}

function nextWasteId(records) {
  const max = records.reduce((acc, r) => {
    const n = Number(String(r.id).replace(/^w-/, ''));
    return Number.isFinite(n) ? Math.max(acc, n) : acc;
  }, 0);
  return `w-${String(max + 1).padStart(2, '0')}`;
}

async function getWasteMock(filters = {}, role) {
  await delay();
  const showMoney = canSeeFinancials(role);
  const { branchId = BRANCH_ALL, status, reasonId, search } = filters;
  const inBranch = (r) => branchId === BRANCH_ALL || r.branchId === branchId;

  // Same set the API totals over: branch + status + reason, before search.
  const settled = getMockRecords()
    .filter(inBranch)
    .filter((r) => !status || r.status === status)
    .filter((r) => !reasonId || r.reason === reasonId);
  const totalValue = showMoney
    ? settled.reduce((sum, r) => sum + Number(r.qty) * Number(r.unitCost), 0)
    : null;

  const q = (search ?? '').trim();
  const visible = q
    ? settled.filter(
        (r) => (materialById(r.materialId)?.name ?? '').includes(q) || (r.menuItemName ?? '').includes(q),
      )
    : settled;

  return {
    records: visible.map((r) => toPageRecord(r, showMoney)),
    recordsCount: settled.length,
    totalValue,
  };
}

async function getWasteReasonsMock() {
  await delay(150);
  return Object.values(WASTE_REASONS).map((r) => ({ id: r.id, label: r.label }));
}

function nextGroupId(records) {
  const max = records.reduce((acc, r) => {
    const n = Number(String(r.groupId ?? '').replace(/^wg-/, ''));
    return Number.isFinite(n) ? Math.max(acc, n) : acc;
  }, 0);
  return `wg-${String(max + 1).padStart(2, '0')}`;
}

async function logWasteMock({ branchId, type = 'material', ingredientId, menuItemId, reasonId, qty, notes, recordedBy }, role) {
  await delay();
  const showMoney = canSeeFinancials(role);
  const records = getMockRecords();

  // Dish waste: one record per recipe line, sharing a group id — same
  // shape as the API. The limit applies to the total, not per line.
  if (type === 'dish') {
    const recipe = MOCK_RECIPES.find((r) => r.menuItemId === menuItemId && r.isActive);
    if (!recipe) throw new Error('الطبق ده ملوش وصفة نشطة.');
    const dish = MOCK_MENU_ITEMS.find((d) => d.id === menuItemId);
    const groupId = nextGroupId(records);
    const startId = records.reduce((acc, r) => {
      const n = Number(String(r.id).replace(/^w-/, ''));
      return Number.isFinite(n) ? Math.max(acc, n) : acc;
    }, 0);
    const lines = recipe.items.map((it, i) => {
      const material = materialById(it.materialId);
      return {
        id: `w-${String(startId + 1 + i).padStart(2, '0')}`,
        groupId,
        menuItemId,
        menuItemName: dish?.name ?? menuItemId,
        dishQty: Number(qty),
        branchId,
        materialId: it.materialId,
        qty: Number(it.qty) * Number(qty),
        unitCost: Number(material?.unitCost ?? 0),
        reason: reasonId,
        date: new Date().toISOString(),
        recordedBy: recordedBy ?? 'أنت',
        notes: notes ?? null,
      };
    });
    const total = lines.reduce((sum, l) => sum + l.qty * l.unitCost, 0);
    const status = total > WASTE_AUTO_APPROVE_LIMIT ? 'pending' : 'approved';
    lines.forEach((l) => {
      l.status = status;
      records.unshift(l);
    });
    writeStore(records);
    return {
      ...toPageRecord(lines[0], showMoney),
      isDish: true,
      groupId,
      menuItemId,
      menuItemName: dish?.name ?? menuItemId,
      dishQty: Number(qty),
      displayName: `${qty} × ${dish?.name ?? menuItemId}`,
      grossValue: showMoney ? total : undefined,
      lines: lines.map((l) => toPageRecord(l, showMoney)),
      qty: Number(qty),
      baseUnit: 'طبق',
      ingredientName: `${qty} × ${dish?.name ?? menuItemId}`,
    };
  }

  const material = materialById(ingredientId);
  const gross = Number(qty) * Number(material?.unitCost ?? 0);
  const record = {
    id: nextWasteId(records),
    branchId,
    materialId: ingredientId,
    qty: Number(qty),
    unitCost: Number(material?.unitCost ?? 0),
    reason: reasonId,
    date: new Date().toISOString(),
    recordedBy: recordedBy ?? 'أنت',
    status: gross > WASTE_AUTO_APPROVE_LIMIT ? 'pending' : 'approved',
    notes: notes ?? null,
  };
  records.unshift(record);
  writeStore(records);
  // Mock stock is static (computed from the frozen batches), so logging
  // only changes the record — the API deducts FEFO stock for real.
  return toPageRecord(record, showMoney);
}

async function reviewWasteMock(id, status, notes, role) {
  await delay();
  const records = getMockRecords();
  const record = records.find((r) => r.id === id);
  if (!record) throw new Error('سجل الهدر ده مش موجود.');
  if (record.status !== 'pending') throw new Error('سجل الهدر ده مش مستني مراجعة.');
  // A dish-waste line reviews its whole group at once — same as the API.
  const group = record.groupId ? records.filter((r) => r.groupId === record.groupId) : [record];
  group.forEach((r) => {
    r.status = status;
    r.reviewedBy = 'أنت';
    r.reviewedAt = new Date().toISOString();
    r.reviewNotes = notes ?? null;
  });
  writeStore(records);
  return toPageRecord(record, canSeeFinancials(role));
}

/** Map one API record (snake_case) to the shape the pages render. */
function mapRecord(w, showMoney) {
  const isDish = w.group_id !== null && w.group_id !== undefined;
  const base = {
    id: w.id,
    branchId: w.branch_id,
    branchName: w.branch_name ?? '',
    ingredientId: w.ingredient_id,
    ingredientName: w.ingredient_name ?? '',
    baseUnit: '',
    reasonId: w.reason_id,
    reasonLabel: w.reason_label ?? '',
    qty: Number(w.qty),
    status: w.status,
    statusLabel: w.status_label ?? WASTE_STATUS_META[w.status]?.label ?? w.status,
    recordedBy: w.recorded_by ?? '',
    reviewedBy: w.reviewed_by ?? null,
    reviewedAt: w.reviewed_at ?? null,
    reviewNotes: w.review_notes ?? null,
    deductedAt: w.deducted_at ?? null,
    notes: w.notes ?? null,
    createdAt: w.created_at,
    isDish,
    groupId: w.group_id ?? null,
    menuItemId: w.menu_item_id ?? null,
    menuItemName: w.menu_item_name ?? null,
    dishQty: w.dish_qty !== null && w.dish_qty !== undefined ? Number(w.dish_qty) : null,
    displayName: isDish ? `${w.dish_qty} × ${w.menu_item_name}` : w.ingredient_name ?? '',
  };
  // Kitchen: the server already omits unit_cost/gross_value; keep the shape identical.
  return showMoney && w.unit_cost !== undefined
    ? { ...base, unitCost: Number(w.unit_cost), grossValue: Number(w.gross_value) }
    : base;
}

/**
 * Collapse dish-waste lines into one display row per group ("N × dish"),
 * so the list shows events, not recipe lines. Material records pass
 * through unchanged. The row's `firstLineId` is what approve/reject
 * act on — the server reviews the whole group from any one line.
 */
export function groupWasteRows(records) {
  const rows = [];
  const seen = new Map();
  records.forEach((r) => {
    if (!r.groupId) {
      rows.push(r);
      return;
    }
    if (!seen.has(r.groupId)) {
      const row = {
        ...r,
        id: r.groupId,
        firstLineId: r.id,
        displayName: r.displayName ?? `${r.dishQty} × ${r.menuItemName}`,
        ingredientName: r.displayName ?? `${r.dishQty} × ${r.menuItemName}`,
        qty: r.dishQty ?? r.qty,
        baseUnit: 'طبق',
        lines: [],
        grossValue: undefined,
      };
      seen.set(r.groupId, row);
      rows.push(row);
    }
    const row = seen.get(r.groupId);
    row.lines.push(r);
    if (r.grossValue !== undefined) {
      row.grossValue = (row.grossValue ?? 0) + r.grossValue;
    }
  });
  return rows;
}

async function getWasteApi(filters = {}, role) {
  const { branchId = BRANCH_ALL, status, reasonId, search } = filters;
  const params = { branch_id: branchId };
  if (status) params.status = status;
  if (reasonId) params.reason_id = reasonId;
  const data = await apiRequest({ method: 'get', url: '/api/waste', params });
  const showMoney = canSeeFinancials(role) && data.total_value !== null;
  const records = (data.waste ?? []).map((w) => mapRecord(w, showMoney));
  // The API has no name search; filter client-side like the mock does.
  // Dish lines match on the dish name as well as the ingredient name.
  const q = (search ?? '').trim();
  return {
    records: q
      ? records.filter((r) => r.ingredientName.includes(q) || (r.displayName ?? '').includes(q))
      : records,
    recordsCount: Number(data.records_count ?? records.length),
    totalValue: showMoney && data.total_value !== null && data.total_value !== undefined
      ? Number(data.total_value)
      : null,
  };
}

async function getWasteReasonsApi() {
  const data = await apiRequest({ method: 'get', url: '/api/waste-reasons' });
  return (data.waste_reasons ?? []).map((r) => ({ id: r.id, label: r.label }));
}

async function logWasteApi({ branchId, type = 'material', ingredientId, menuItemId, reasonId, qty, notes }, role) {
  const showMoney = canSeeFinancials(role);
  const data = await apiRequest(
    {
      method: 'post',
      url: '/api/waste',
      data:
        type === 'dish'
          ? { branch_id: branchId, type: 'dish', menu_item_id: menuItemId, reason_id: reasonId, qty, notes: notes ?? null }
          : { branch_id: branchId, ingredient_id: ingredientId, reason_id: reasonId, qty, notes: notes ?? null },
    },
    { needsCsrf: true },
  );

  // Dish waste comes back as a group: the first line plus the group
  // summary, shaped like one record for the result screen.
  if (data.waste_group) {
    const g = data.waste_group;
    const first = mapRecord(data.waste, showMoney);
    return {
      ...first,
      isDish: true,
      groupId: g.group_id,
      menuItemId: g.menu_item_id,
      menuItemName: g.menu_item_name,
      dishQty: Number(g.dish_qty),
      displayName: `${g.dish_qty} × ${g.menu_item_name}`,
      ingredientName: `${g.dish_qty} × ${g.menu_item_name}`,
      qty: Number(g.dish_qty),
      baseUnit: 'طبق',
      status: g.status,
      statusLabel: g.status_label,
      grossValue: showMoney && g.total_value !== null && g.total_value !== undefined ? Number(g.total_value) : undefined,
      lines: (g.records ?? []).map((w) => mapRecord(w, showMoney)),
    };
  }

  return mapRecord(data.waste, showMoney);
}

async function reviewWasteApi(id, action, notes, role) {
  const data = await apiRequest(
    { method: 'post', url: `/api/waste/${id}/${action}`, data: { review_notes: notes ?? null } },
    { needsCsrf: true },
  );
  return mapRecord(data.waste, canSeeFinancials(role));
}

export async function getWaste(filters = {}, role) {
  return API_URL ? getWasteApi(filters, role) : getWasteMock(filters, role);
}

export async function getWasteReasons() {
  return API_URL ? getWasteReasonsApi() : getWasteReasonsMock();
}

/** The request never carries a price — the server derives it from FEFO. */
export async function logWaste(input, role) {
  return API_URL ? logWasteApi(input, role) : logWasteMock(input, role);
}

export async function approveWaste(id, notes, role) {
  return API_URL
    ? reviewWasteApi(id, 'approve', notes, role)
    : reviewWasteMock(id, 'approved', notes, role);
}

export async function rejectWaste(id, notes, role) {
  return API_URL
    ? reviewWasteApi(id, 'reject', notes, role)
    : reviewWasteMock(id, 'rejected', notes, role);
}
