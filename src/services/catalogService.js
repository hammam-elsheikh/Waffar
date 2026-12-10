/**
 * Catalog lookups — the small lists the purchasing/receiving forms need
 * (suppliers and materials). Same adapter/fallback pattern as the other
 * services: real API when `VITE_API_URL` is set, mock data otherwise.
 */
import { API_URL, apiRequest } from './api/client.js';
import { MOCK_MATERIALS, MOCK_PURCHASE_ORDERS, MOCK_RECEIPTS, MOCK_SUPPLIERS } from './mockDashboardData.js';

const delay = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms));

const SUPPLIERS_KEY = 'waffer.mock.suppliers';
// The mock order/receipt stores live in the other services; the mock
// supplier delete only needs to know whether a supplier is referenced,
// so it reads their localStorage keys (falling back to the frozen seeds).
const ORDERS_KEY = 'waffer.mock.purchaseOrders';
const RECEIPTS_KEY = 'waffer.mock.receipts';

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(SUPPLIERS_KEY)) ?? null;
  } catch {
    return null;
  }
}

function writeStore(suppliers) {
  try {
    localStorage.setItem(SUPPLIERS_KEY, JSON.stringify(suppliers));
  } catch {
    /* ignore: the data just will not persist */
  }
}

function getMockSuppliers() {
  let suppliers = readStore();
  if (!suppliers) {
    suppliers = MOCK_SUPPLIERS.map((s) => ({ ...s }));
    writeStore(suppliers);
  }
  return suppliers;
}

function readReferencedStore(key, seed) {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? seed;
  } catch {
    return seed;
  }
}

/** A supplier with orders or receipts cannot be deleted — same as the API. */
function supplierIsReferenced(id) {
  const orders = readReferencedStore(ORDERS_KEY, MOCK_PURCHASE_ORDERS);
  const receipts = readReferencedStore(RECEIPTS_KEY, MOCK_RECEIPTS);
  return orders.some((o) => o.supplierId === id) || receipts.some((r) => r.supplierId === id);
}

async function getSuppliersApi() {
  const data = await apiRequest({ method: 'get', url: '/api/suppliers' });
  return (data.suppliers ?? []).map((s) => ({
    id: s.id,
    name: s.name,
    phone: s.phone ?? '',
    email: s.email ?? '',
  }));
}

async function getSuppliersMock() {
  await delay();
  return getMockSuppliers().map((s) => ({ ...s }));
}

/** [{ id, name, phone, email }] */
export async function getSuppliers() {
  return API_URL ? getSuppliersApi() : getSuppliersMock();
}

async function createSupplierApi({ name, phone, email }) {
  const data = await apiRequest(
    { method: 'post', url: '/api/suppliers', data: { name, phone: phone || null, email: email || null } },
    { needsCsrf: true },
  );
  const s = data.supplier;
  return { id: s.id, name: s.name, phone: s.phone ?? '', email: s.email ?? '' };
}

async function createSupplierMock({ name, phone, email }) {
  await delay();
  const suppliers = getMockSuppliers();
  // The server derives the id from the name; the mock just needs a unique one.
  const supplier = {
    id: `s-custom-${Date.now().toString(36)}`,
    name,
    phone: phone ?? '',
    email: email ?? '',
  };
  suppliers.push(supplier);
  writeStore(suppliers);
  return { ...supplier };
}

export async function createSupplier(input) {
  return API_URL ? createSupplierApi(input) : createSupplierMock(input);
}

async function updateSupplierApi(id, { name, phone, email }) {
  const data = await apiRequest(
    { method: 'put', url: `/api/suppliers/${id}`, data: { name, phone: phone || null, email: email || null } },
    { needsCsrf: true },
  );
  const s = data.supplier;
  return { id: s.id, name: s.name, phone: s.phone ?? '', email: s.email ?? '' };
}

async function updateSupplierMock(id, { name, phone, email }) {
  await delay();
  const suppliers = getMockSuppliers();
  const supplier = suppliers.find((s) => String(s.id) === String(id));
  if (!supplier) throw new Error('المورّد ده مش موجود.');
  supplier.name = name;
  supplier.phone = phone ?? '';
  supplier.email = email ?? '';
  writeStore(suppliers);
  return { ...supplier };
}

export async function updateSupplier(id, input) {
  return API_URL ? updateSupplierApi(id, input) : updateSupplierMock(id, input);
}

async function deleteSupplierApi(id) {
  await apiRequest({ method: 'delete', url: `/api/suppliers/${id}` }, { needsCsrf: true });
}

async function deleteSupplierMock(id) {
  await delay();
  if (supplierIsReferenced(id)) throw new Error('مينفعش تحذف مورّد عنده طلبات شراء أو استلامات.');
  const suppliers = getMockSuppliers();
  const index = suppliers.findIndex((s) => String(s.id) === String(id));
  if (index === -1) throw new Error('المورّد ده مش موجود.');
  suppliers.splice(index, 1);
  writeStore(suppliers);
}

export async function deleteSupplier(id) {
  return API_URL ? deleteSupplierApi(id) : deleteSupplierMock(id);
}

async function getIngredientsApi() {
  const data = await apiRequest({ method: 'get', url: '/api/ingredients' });
  return (data.ingredients ?? []).map((m) => ({
    id: m.id,
    name: m.name,
    category: m.category ?? '',
    baseUnit: m.base_unit ?? '',
    parLevel: Number(m.par_level ?? 0),
    stock: Number(m.stock ?? 0),
    // Kitchen: the server already omits unit_cost; keep the shape identical.
    unitCost: m.unit_cost !== undefined ? Number(m.unit_cost) : undefined,
  }));
}

async function getIngredientsMock() {
  await delay();
  return MOCK_MATERIALS.map((m) => ({ ...m, stock: 0 }));
}

/** [{ id, name, category, baseUnit, parLevel, stock, unitCost? }] */
export async function getIngredients() {
  return API_URL ? getIngredientsApi() : getIngredientsMock();
}
