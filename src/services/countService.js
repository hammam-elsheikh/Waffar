/**
 * Stock-count service — the Stock Counts pages call these functions only.
 *
 * - When `VITE_API_URL` is set, the Laravel API answers
 *   (`GET/POST/PUT/DELETE /stock-counts`, `POST /stock-counts/:id/submit`,
 *   `POST /stock-counts/:id/approve`) and the snake_case response is mapped
 *   to the camelCase shape the pages render.
 * - Otherwise the mock implementation answers from an in-memory store
 *   (localStorage-backed, seeded from the frozen mock constants), so the
 *   frontend works with zero backend for development and demos.
 *
 * Counts carry no money anywhere — variance is in kg only, for every role.
 * Drafts and pending counts never touch stock; only approval moves it
 * (the API does that for real; mock stock is static, so mock approval only
 * flips the status and freezes the variance).
 */
import { API_URL, apiRequest } from './api/client.js';
import { BRANCH_ALL, MOCK_BATCHES, MOCK_MATERIALS, MOCK_STOCK_COUNTS } from './mockDashboardData.js';
import { MOCK_BRANCHES } from './mockData.js';
import { COUNT_STATUS_META, materialStock, varianceFor } from '../utils/dashboard.js';

const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));

const COUNTS_KEY = 'waffer.mock.counts';

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(COUNTS_KEY)) ?? null;
  } catch {
    return null;
  }
}

function writeStore(counts) {
  try {
    localStorage.setItem(COUNTS_KEY, JSON.stringify(counts));
  } catch {
    /* ignore: the data just will not persist */
  }
}

const branchById = (id) => MOCK_BRANCHES.find((b) => b.id === id);
const materialById = (id) => MOCK_MATERIALS.find((m) => m.id === id);

/**
 * The mock seed counts only carry a summary (items count + total diff), so
 * the detail items are derived deterministically: the counted quantities
 * are the branch stock plus a share of the seed's total diff, so the item
 * diffs always add up to the seed's total.
 */
function seedItems(count) {
  const batches = MOCK_BATCHES.filter((b) => b.branchId === count.branchId);
  const start = Number(String(count.id).replace(/^sc-/, '')) % MOCK_MATERIALS.length;
  const materials = Array.from({ length: count.itemsCount }, (_, i) => MOCK_MATERIALS[(start + i) % MOCK_MATERIALS.length]);
  const perItem = Math.round(((count.totalDiffKg / count.itemsCount) * 1000)) / 1000;
  let remaining = count.totalDiffKg;
  return materials.map((m, i) => {
    const theoretical = materialStock(m.id, batches);
    const diff = i === materials.length - 1 ? Math.round(remaining * 1000) / 1000 : perItem;
    remaining -= diff;
    const counted = Math.max(0, Math.round((theoretical + diff) * 1000) / 1000);
    const variance = varianceFor(theoretical, counted);
    return {
      ingredientId: m.id,
      ingredientName: m.name,
      baseUnit: m.baseUnit,
      countedQty: counted,
      theoreticalQty: theoretical,
      difference: variance.difference,
      differencePct: variance.differencePct,
      exceedsTolerance: variance.exceedsTolerance,
    };
  });
}

function toPageCount(c, items) {
  const totalDiff = Math.round(items.reduce((sum, it) => sum + it.difference, 0) * 1000) / 1000;
  return {
    id: c.id,
    number: c.number,
    branchId: c.branchId,
    branchName: branchById(c.branchId)?.name ?? '',
    status: c.status,
    statusLabel: COUNT_STATUS_META[c.status]?.label ?? c.status,
    createdBy: c.createdBy ?? 'سارة أمين المخزن',
    submittedAt: c.submittedAt ?? null,
    approvedBy: c.approvedBy ?? null,
    approvedAt: c.approvedAt ?? null,
    items,
    itemsCount: items.length,
    totalDiff,
    varianceFinal: c.status === 'approved',
    createdAt: c.date,
  };
}

function getMockCounts() {
  let counts = readStore();
  if (!counts) {
    counts = MOCK_STOCK_COUNTS.map((c) => ({ ...c, items: null }));
    writeStore(counts);
  }
  return counts;
}

function mockItems(count) {
  if (count.items) return count.items;
  return seedItems(count);
}

function nextCountNumber(counts) {
  const max = counts.reduce((acc, c) => {
    const n = Number(String(c.number).replace(/^SC-/, ''));
    return Number.isFinite(n) ? Math.max(acc, n) : acc;
  }, 0);
  return max + 1;
}

async function getCountsMock(branchId = BRANCH_ALL) {
  await delay();
  const counts = getMockCounts()
    .filter((c) => branchId === BRANCH_ALL || c.branchId === branchId)
    .sort((a, b) => new Date(b.date) - new Date(a.date));
  return counts.map((c) => toPageCount(c, mockItems(c)));
}

async function getCountMock(id) {
  await delay();
  const count = getMockCounts().find((c) => c.id === id);
  if (!count) throw new Error('الجرد ده مش موجود.');
  return toPageCount(count, mockItems(count));
}

async function createCountMock({ branchId, items }) {
  await delay();
  const counts = getMockCounts();
  const number = nextCountNumber(counts);
  const batches = MOCK_BATCHES.filter((b) => b.branchId === branchId);
  const count = {
    id: `sc-${number}`,
    number: `SC-${number}`,
    branchId,
    status: 'draft',
    date: new Date().toISOString(),
    createdBy: 'أنت',
    items: items.map((it) => {
      const m = materialById(it.ingredientId);
      const theoretical = materialStock(it.ingredientId, batches);
      const variance = varianceFor(theoretical, Number(it.countedQty));
      return {
        ingredientId: it.ingredientId,
        ingredientName: m?.name ?? it.ingredientId,
        baseUnit: m?.baseUnit ?? '',
        countedQty: Number(it.countedQty),
        theoreticalQty: theoretical,
        difference: variance.difference,
        differencePct: variance.differencePct,
        exceedsTolerance: variance.exceedsTolerance,
      };
    }),
  };
  counts.unshift(count);
  writeStore(counts);
  return toPageCount(count, count.items);
}

async function updateCountMock(id, { items }) {
  await delay();
  const counts = getMockCounts();
  const count = counts.find((c) => c.id === id);
  if (!count) throw new Error('الجرد ده مش موجود.');
  if (count.status !== 'draft') throw new Error('الجرد ده مش مسودة — مينفعش يتعدّل بعد ما اتبعت.');
  const batches = MOCK_BATCHES.filter((b) => b.branchId === count.branchId);
  count.items = items.map((it) => {
    const m = materialById(it.ingredientId);
    const theoretical = materialStock(it.ingredientId, batches);
    const variance = varianceFor(theoretical, Number(it.countedQty));
    return {
      ingredientId: it.ingredientId,
      ingredientName: m?.name ?? it.ingredientId,
      baseUnit: m?.baseUnit ?? '',
      countedQty: Number(it.countedQty),
      theoreticalQty: theoretical,
      difference: variance.difference,
      differencePct: variance.differencePct,
      exceedsTolerance: variance.exceedsTolerance,
    };
  });
  writeStore(counts);
  return toPageCount(count, count.items);
}

async function deleteCountMock(id) {
  await delay();
  const counts = getMockCounts();
  const count = counts.find((c) => c.id === id);
  if (!count) throw new Error('الجرد ده مش موجود.');
  if (count.status !== 'draft') throw new Error('الجرد ده مش مسودة — مينفعش يتحذف بعد ما اتبعت.');
  writeStore(counts.filter((c) => c.id !== id));
}

async function submitCountMock(id) {
  await delay();
  const counts = getMockCounts();
  const count = counts.find((c) => c.id === id);
  if (!count) throw new Error('الجرد ده مش موجود.');
  if (count.status !== 'draft') throw new Error('الجرد ده مش مسودة — مينفعش يتبعت.');
  count.status = 'pending_approval';
  count.submittedAt = new Date().toISOString();
  writeStore(counts);
  return toPageCount(count, mockItems(count));
}

async function approveCountMock(id) {
  await delay();
  const counts = getMockCounts();
  const count = counts.find((c) => c.id === id);
  if (!count) throw new Error('الجرد ده مش موجود.');
  if (count.status !== 'pending_approval') throw new Error('الجرد ده مش مستني اعتماد.');
  count.status = 'approved';
  count.approvedBy = 'أنت';
  count.approvedAt = new Date().toISOString();
  writeStore(counts);
  return toPageCount(count, mockItems(count));
}

/** Map one API count (snake_case) to the shape the pages render. */
function mapCount(c) {
  const items = (c.items ?? []).map((it) => {
    const countedQty = Number(it.counted_qty);
    const difference = Number(it.difference);
    // Before approval the API returns a live variance preview and no
    // stored theoretical qty — derive it from counted − difference.
    const theoreticalQty = it.theoretical_qty !== null && it.theoretical_qty !== undefined
      ? Number(it.theoretical_qty)
      : Math.round((countedQty - difference) * 1000) / 1000;
    return {
      ingredientId: it.ingredient_id,
      ingredientName: it.ingredient_name ?? '',
      baseUnit: it.base_unit ?? '',
      countedQty,
      theoreticalQty,
      difference,
      differencePct: it.difference_pct !== null && it.difference_pct !== undefined ? Number(it.difference_pct) : null,
      exceedsTolerance: Boolean(it.exceeds_tolerance),
    };
  });
  return {
    id: c.id,
    number: c.number,
    branchId: c.branch_id,
    branchName: c.branch_name ?? '',
    status: c.status,
    statusLabel: c.status_label ?? COUNT_STATUS_META[c.status]?.label ?? c.status,
    createdBy: c.created_by ?? '',
    submittedAt: c.submitted_at ?? null,
    approvedBy: c.approved_by ?? null,
    approvedAt: c.approved_at ?? null,
    items,
    itemsCount: Number(c.items_count ?? items.length),
    totalDiff: Number(c.total_diff ?? 0),
    varianceFinal: Boolean(c.variance_final),
    createdAt: c.created_at,
  };
}

async function getCountsApi(branchId = BRANCH_ALL) {
  const data = await apiRequest({ method: 'get', url: '/api/stock-counts', params: { branch_id: branchId } });
  return (data.stock_counts ?? []).map(mapCount);
}

async function getCountApi(id) {
  const data = await apiRequest({ method: 'get', url: `/api/stock-counts/${id}` });
  return mapCount(data.stock_count);
}

async function createCountApi({ branchId, items }) {
  const data = await apiRequest(
    {
      method: 'post',
      url: '/api/stock-counts',
      data: { branch_id: branchId, items: items.map((it) => ({ ingredient_id: it.ingredientId, counted_qty: it.countedQty })) },
    },
    { needsCsrf: true },
  );
  return mapCount(data.stock_count);
}

async function updateCountApi(id, { items }) {
  const data = await apiRequest(
    {
      method: 'put',
      url: `/api/stock-counts/${id}`,
      data: { items: items.map((it) => ({ ingredient_id: it.ingredientId, counted_qty: it.countedQty })) },
    },
    { needsCsrf: true },
  );
  return mapCount(data.stock_count);
}

async function deleteCountApi(id) {
  await apiRequest({ method: 'delete', url: `/api/stock-counts/${id}` }, { needsCsrf: true });
}

async function submitCountApi(id) {
  const data = await apiRequest(
    { method: 'post', url: `/api/stock-counts/${id}/submit`, data: {} },
    { needsCsrf: true },
  );
  return mapCount(data.stock_count);
}

async function approveCountApi(id) {
  const data = await apiRequest(
    { method: 'post', url: `/api/stock-counts/${id}/approve`, data: {} },
    { needsCsrf: true },
  );
  return mapCount(data.stock_count);
}

export async function getCounts(branchId = BRANCH_ALL) {
  return API_URL ? getCountsApi(branchId) : getCountsMock(branchId);
}

export async function getCount(id) {
  return API_URL ? getCountApi(id) : getCountMock(id);
}

export async function createCount(input) {
  return API_URL ? createCountApi(input) : createCountMock(input);
}

export async function updateCount(id, input) {
  return API_URL ? updateCountApi(id, input) : updateCountMock(id, input);
}

export async function deleteCount(id) {
  return API_URL ? deleteCountApi(id) : deleteCountMock(id);
}

export async function submitCount(id) {
  return API_URL ? submitCountApi(id) : submitCountMock(id);
}

export async function approveCount(id) {
  return API_URL ? approveCountApi(id) : approveCountMock(id);
}
