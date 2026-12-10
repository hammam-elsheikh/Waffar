/**
 * Sales service — the Sales pages call these functions only.
 *
 * - When `VITE_API_URL` is set, the Laravel API answers
 *   (`GET/POST /sales`, `POST /sales/import/preview`, `POST /sales/import`)
 *   and the snake_case response is mapped to the camelCase shape the pages
 *   render. Price and cost come from the server snapshot at sale time; a
 *   duplicate sale (same branch + dish + date + qty) is a 422. The server
 *   already strips prices/costs for kitchen staff (spec §3.2); the mapper
 *   keeps the same stripping as a UX layer.
 * - Otherwise the mock implementation answers from an in-memory store
 *   (localStorage-backed, seeded from the frozen mock constants), so the
 *   frontend works with zero backend for development and demos. The mock
 *   CSV import parses rows in the browser and applies the same
 *   valid / invalid / duplicate split as the server.
 */
import { API_URL, apiRequest } from './api/client.js';
import { BRANCH_ALL, MOCK_MATERIALS, MOCK_MENU_ITEMS, MOCK_RECIPES, MOCK_SALES } from './mockDashboardData.js';
import { MOCK_BRANCHES } from './mockData.js';
import { canSeeFinancials } from '../utils/permissions.js';

const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));

const SALES_KEY = 'waffer.mock.sales';

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(SALES_KEY)) ?? null;
  } catch {
    return null;
  }
}

function writeStore(sales) {
  try {
    localStorage.setItem(SALES_KEY, JSON.stringify(sales));
  } catch {
    /* ignore: the data just will not persist */
  }
}

const branchById = (id) => MOCK_BRANCHES.find((b) => b.id === id);
const menuItemById = (id) => MOCK_MENU_ITEMS.find((m) => m.id === id);
const materialById = (id) => MOCK_MATERIALS.find((m) => m.id === id);

/** Dish cost from the active mock recipe × the materials' unit costs. */
function mockDishCost(menuItemId) {
  const recipe = MOCK_RECIPES.find((r) => r.menuItemId === menuItemId && r.isActive);
  if (!recipe) return null;
  const cost = recipe.items.reduce((sum, it) => {
    const material = materialById(it.materialId);
    return sum + it.qty * (material?.unitCost ?? 0);
  }, 0);
  return Math.round(cost * 100) / 100;
}

function getMockSales() {
  let sales = readStore();
  if (!sales) {
    sales = MOCK_SALES.map((s) => ({ ...s }));
    writeStore(sales);
  }
  return sales;
}

function isDuplicate(sales, branchId, menuItemId, soldOn, qty) {
  return sales.some(
    (s) =>
      s.branchId === branchId
      && s.menuItemId === menuItemId
      && s.soldOn === soldOn
      && Number(s.qty) === Number(qty),
  );
}

/** Shape the pages render (mock seed sales already look like this). */
function toPageSale(s, showMoney) {
  const base = {
    id: s.id,
    branchId: s.branchId,
    branchName: branchById(s.branchId)?.name ?? '',
    menuItemId: s.menuItemId,
    menuItemName: menuItemById(s.menuItemId)?.name ?? s.menuItemId,
    recipeVersion: s.recipeVersion ?? null,
    qty: Number(s.qty),
    soldOn: s.soldOn,
    recordedBy: s.recordedBy ?? '',
    createdAt: s.createdAt ?? null,
  };
  return showMoney
    ? {
      ...base,
      unitPrice: Number(s.unitPrice),
      unitCost: Number(s.unitCost),
      totalPrice: Number(s.totalPrice),
      totalCost: Number(s.totalCost),
    }
    : base;
}

function summarize(sales, showMoney) {
  return {
    recordsCount: sales.length,
    totalQty: sales.reduce((sum, s) => sum + Number(s.qty), 0),
    totalRevenue: showMoney ? sales.reduce((sum, s) => sum + Number(s.totalPrice), 0) : null,
    totalCost: showMoney ? sales.reduce((sum, s) => sum + Number(s.totalCost), 0) : null,
  };
}

async function getSalesMock(filters = {}, role) {
  await delay();
  // Kitchen staff have no sales access at all — the API returns 403.
  if (!canSeeFinancials(role)) throw new Error('معندكش صلاحية تشوف المبيعات.');
  const showMoney = canSeeFinancials(role);
  const { branchId = BRANCH_ALL, menuItemId, from, to } = filters;
  const settled = getMockSales()
    .filter((s) => branchId === BRANCH_ALL || s.branchId === branchId)
    .filter((s) => !menuItemId || s.menuItemId === menuItemId)
    .filter((s) => !from || s.soldOn >= from)
    .filter((s) => !to || s.soldOn <= to)
    .sort((a, b) => (a.soldOn < b.soldOn ? 1 : a.soldOn > b.soldOn ? -1 : 0));
  return {
    sales: settled.map((s) => toPageSale(s, showMoney)),
    ...summarize(settled, showMoney),
  };
}

async function getSaleMock(id, role) {
  await delay();
  if (!canSeeFinancials(role)) throw new Error('معندكش صلاحية تشوف المبيعات.');
  const sale = getMockSales().find((s) => String(s.id) === String(id));
  if (!sale) throw new Error('البيع ده مش موجود.');
  return toPageSale(sale, canSeeFinancials(role));
}

async function createSaleMock({ branchId, menuItemId, qty, soldOn }, role) {
  await delay();
  if (!canSeeFinancials(role)) throw new Error('معندكش صلاحية تسجّل مبيعات.');
  const menuItem = menuItemById(menuItemId);
  if (!menuItem) throw new Error('اختار طبق من المنيو.');
  const sales = getMockSales();
  if (isDuplicate(sales, branchId, menuItemId, soldOn, qty)) {
    throw new Error('البيع ده متسجّل قبل كده بنفس الفرع والطبق والتاريخ والكمية.');
  }
  const unitCost = mockDishCost(menuItemId) ?? 0;
  const sale = {
    id: `s-${Date.now().toString(36)}`,
    branchId,
    menuItemId,
    recipeVersion: MOCK_RECIPES.find((r) => r.menuItemId === menuItemId && r.isActive)?.version ?? null,
    qty: Number(qty),
    unitPrice: menuItem.price,
    unitCost,
    totalPrice: Number(qty) * menuItem.price,
    totalCost: Math.round(Number(qty) * unitCost * 100) / 100,
    soldOn,
    recordedBy: 'أنت',
    createdAt: new Date().toISOString(),
  };
  sales.unshift(sale);
  writeStore(sales);
  return toPageSale(sale, canSeeFinancials(role));
}

/** Parse CSV text the same way the server does: header + data rows. */
export function parseSalesCsv(csvText) {
  const lines = csvText.split(/\r?\n/).map((l) => l.trim()).filter((l) => l !== '');
  const rows = [];
  const parseErrors = [];
  lines.forEach((line, index) => {
    const lineNo = index + 1;
    const parts = line.split(',').map((p) => p.trim());
    // Skip the header row when present.
    if (index === 0 && parts[0] === 'menu_item_id' && parts[1] === 'qty' && parts[2] === 'sold_on') return;
    if (parts.length !== 3) {
      parseErrors.push({ line: lineNo, errors: ['السطر لازم يكون فيه 3 أعمدة: menu_item_id,qty,sold_on'] });
      return;
    }
    const [menuItemId, qtyRaw, soldOn] = parts;
    rows.push({ line: lineNo, menuItemId, qty: Number(qtyRaw), qtyRaw, soldOn });
  });
  return { rows, parseErrors };
}

function validateImportRow(row) {
  const errors = [];
  if (!menuItemById(row.menuItemId)) errors.push(`الطبق ${row.menuItemId} مش موجود في المنيو.`);
  if (!Number.isFinite(row.qty) || row.qty <= 0) errors.push('الكمية لازم تكون رقم أكبر من صفر.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(row.soldOn) || Number.isNaN(Date.parse(row.soldOn))) {
    errors.push('التاريخ لازم يكون بالشكل YYYY-MM-DD.');
  }
  return errors;
}

function splitImport(csvText, branchId) {
  const { rows, parseErrors } = parseSalesCsv(csvText);
  const valid = [];
  const invalid = [...parseErrors];
  const duplicates = [];
  const seenInFile = new Set();
  const existing = getMockSales();
  rows.forEach((row) => {
    const errors = validateImportRow(row);
    if (errors.length > 0) {
      invalid.push({ line: row.line, errors });
      return;
    }
    const key = [branchId, row.menuItemId, row.soldOn, String(row.qty)].join('|');
    if (seenInFile.has(key) || isDuplicate(existing, branchId, row.menuItemId, row.soldOn, row.qty)) {
      duplicates.push(row);
      return;
    }
    seenInFile.add(key);
    valid.push(row);
  });
  return { valid, invalid, duplicates };
}

async function previewImportMock({ branchId, csv }, role) {
  await delay();
  if (!canSeeFinancials(role)) throw new Error('معندكش صلاحية تستورد مبيعات.');
  const { valid, invalid, duplicates } = splitImport(csv, branchId);
  return {
    validCount: valid.length,
    invalidCount: invalid.length,
    duplicatesCount: duplicates.length,
    valid,
    invalid,
    duplicates,
  };
}

async function commitImportMock({ branchId, csv }, role) {
  await delay();
  if (!canSeeFinancials(role)) throw new Error('معندكش صلاحية تستورد مبيعات.');
  const { valid, invalid, duplicates } = splitImport(csv, branchId);
  const sales = getMockSales();
  const importedIds = [];
  valid.forEach((row) => {
    const menuItem = menuItemById(row.menuItemId);
    const unitCost = mockDishCost(row.menuItemId) ?? 0;
    const sale = {
      id: `s-${Date.now().toString(36)}-${importedIds.length}`,
      branchId,
      menuItemId: row.menuItemId,
      recipeVersion: MOCK_RECIPES.find((r) => r.menuItemId === row.menuItemId && r.isActive)?.version ?? null,
      qty: row.qty,
      unitPrice: menuItem.price,
      unitCost,
      totalPrice: row.qty * menuItem.price,
      totalCost: Math.round(row.qty * unitCost * 100) / 100,
      soldOn: row.soldOn,
      recordedBy: 'استيراد CSV',
      createdAt: new Date().toISOString(),
    };
    sales.unshift(sale);
    importedIds.push(sale.id);
  });
  writeStore(sales);
  return {
    imported: importedIds.length,
    skippedDuplicates: duplicates.length,
    invalid: invalid.length,
    importedIds,
  };
}

/** Map one API sale (snake_case) to the shape the pages render. */
function mapSale(s, showMoney) {
  const base = {
    id: s.id,
    branchId: s.branch_id,
    branchName: s.branch_name ?? '',
    menuItemId: s.menu_item_id,
    menuItemName: s.menu_item_name ?? '',
    recipeVersion: s.recipe_version ?? null,
    qty: Number(s.qty),
    soldOn: s.sold_on,
    recordedBy: s.recorded_by ?? '',
    createdAt: s.created_at ?? null,
  };
  return showMoney && s.unit_price !== undefined
    ? {
      ...base,
      unitPrice: Number(s.unit_price),
      unitCost: Number(s.unit_cost),
      totalPrice: Number(s.total_price),
      totalCost: Number(s.total_cost),
    }
    : base;
}

function mapImportRow(r) {
  return {
    line: r.line,
    menuItemId: r.menu_item_id ?? r.menuItemId,
    qty: Number(r.qty),
    soldOn: r.sold_on ?? r.soldOn,
  };
}

async function getSalesApi(filters = {}, role) {
  const { branchId = BRANCH_ALL, menuItemId, from, to } = filters;
  const params = { branch_id: branchId };
  if (menuItemId) params.menu_item_id = menuItemId;
  if (from) params.from = from;
  if (to) params.to = to;
  const data = await apiRequest({ method: 'get', url: '/api/sales', params });
  const showMoney = canSeeFinancials(role);
  return {
    sales: (data.sales ?? []).map((s) => mapSale(s, showMoney)),
    recordsCount: Number(data.records_count ?? data.sales?.length ?? 0),
    totalQty: (data.sales ?? []).reduce((sum, s) => sum + Number(s.qty), 0),
    totalRevenue: showMoney && data.total_revenue !== null && data.total_revenue !== undefined
      ? Number(data.total_revenue)
      : null,
    totalCost: showMoney && data.total_cost !== null && data.total_cost !== undefined
      ? Number(data.total_cost)
      : null,
  };
}

async function getSaleApi(id, role) {
  const data = await apiRequest({ method: 'get', url: `/api/sales/${id}` });
  return mapSale(data.sale, canSeeFinancials(role));
}

async function createSaleApi({ branchId, menuItemId, qty, soldOn }, role) {
  const data = await apiRequest(
    {
      method: 'post',
      url: '/api/sales',
      data: { branch_id: branchId, menu_item_id: menuItemId, qty, sold_on: soldOn },
    },
    { needsCsrf: true },
  );
  return mapSale(data.sale, canSeeFinancials(role));
}

async function previewImportApi({ branchId, csv }, role) {
  const data = await apiRequest(
    { method: 'post', url: '/api/sales/import/preview', data: { branch_id: branchId, csv } },
    { needsCsrf: true },
  );
  return {
    validCount: Number(data.valid_count),
    invalidCount: Number(data.invalid_count),
    duplicatesCount: Number(data.duplicates_count),
    valid: (data.valid ?? []).map(mapImportRow),
    invalid: data.invalid ?? [],
    duplicates: (data.duplicates ?? []).map(mapImportRow),
  };
}

async function commitImportApi({ branchId, csv }, role) {
  const data = await apiRequest(
    { method: 'post', url: '/api/sales/import', data: { branch_id: branchId, csv } },
    { needsCsrf: true },
  );
  const result = data.import ?? {};
  return {
    imported: Number(result.imported ?? 0),
    skippedDuplicates: Number(result.skipped_duplicates ?? 0),
    invalid: Number(result.invalid ?? 0),
    importedIds: result.imported_ids ?? [],
  };
}

export async function getSales(filters = {}, role) {
  return API_URL ? getSalesApi(filters, role) : getSalesMock(filters, role);
}

export async function getSale(id, role) {
  return API_URL ? getSaleApi(id, role) : getSaleMock(id, role);
}

/** Manual sale: price and cost are snapshotted by the server. Manager only. */
export async function createSale(input, role) {
  return API_URL ? createSaleApi(input, role) : createSaleMock(input, role);
}

/** Preview a CSV import: valid / invalid / duplicate rows, no writes. */
export async function previewImport(input, role) {
  return API_URL ? previewImportApi(input, role) : previewImportMock(input, role);
}

/** Commit a CSV import: stores the valid rows, skips duplicates + invalid. */
export async function commitImport(input, role) {
  return API_URL ? commitImportApi(input, role) : commitImportMock(input, role);
}
