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
import { BRANCH_ALL, MOCK_MATERIALS, MOCK_WASTE_RECORDS, WASTE_REASONS } from './mockDashboardData.js';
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
    ? settled.filter((r) => (materialById(r.materialId)?.name ?? '').includes(q))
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

async function logWasteMock({ branchId, ingredientId, reasonId, qty, notes, recordedBy }, role) {
  await delay();
  const showMoney = canSeeFinancials(role);
  const material = materialById(ingredientId);
  const gross = Number(qty) * Number(material?.unitCost ?? 0);
  const record = {
    id: nextWasteId(getMockRecords()),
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
  const records = getMockRecords();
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
  record.status = status;
  record.reviewedBy = 'أنت';
  record.reviewedAt = new Date().toISOString();
  record.reviewNotes = notes ?? null;
  writeStore(records);
  return toPageRecord(record, canSeeFinancials(role));
}

/** Map one API record (snake_case) to the shape the pages render. */
function mapRecord(w, showMoney) {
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
  };
  // Kitchen: the server already omits unit_cost/gross_value; keep the shape identical.
  return showMoney && w.unit_cost !== undefined
    ? { ...base, unitCost: Number(w.unit_cost), grossValue: Number(w.gross_value) }
    : base;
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
  const q = (search ?? '').trim();
  return {
    records: q ? records.filter((r) => r.ingredientName.includes(q)) : records,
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

async function logWasteApi({ branchId, ingredientId, reasonId, qty, notes }, role) {
  const data = await apiRequest(
    {
      method: 'post',
      url: '/api/waste',
      data: { branch_id: branchId, ingredient_id: ingredientId, reason_id: reasonId, qty, notes: notes ?? null },
    },
    { needsCsrf: true },
  );
  return mapRecord(data.waste, canSeeFinancials(role));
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
