/**
 * Purchase-order service — the Purchases pages call these functions only.
 *
 * - When `VITE_API_URL` is set, the Laravel API answers
 *   (`GET /purchase-orders`, `GET /purchase-orders/:id`,
 *   `POST /purchase-orders`, `POST /purchase-orders/:id/send`) and the
 *   snake_case response is mapped to the camelCase shape the pages render.
 *   The server already strips prices/costs for kitchen staff (spec §3.2);
 *   the mapper keeps the same stripping as a UX layer, so the page shape
 *   is identical in both modes.
 * - Otherwise the mock implementation answers from an in-memory store
 *   (localStorage-backed, seeded from the frozen mock constants), so the
 *   frontend works with zero backend for development and demos.
 */
import { API_URL, apiRequest } from './api/client.js';
import { BRANCH_ALL, MOCK_MATERIALS, MOCK_PURCHASE_ORDERS, MOCK_SUPPLIERS } from './mockDashboardData.js';
import { MOCK_BRANCHES } from './mockData.js';
import { PO_STATUS_META } from '../utils/dashboard.js';
import { canSeeFinancials } from '../utils/permissions.js';

const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));

const ORDERS_KEY = 'waffer.mock.purchaseOrders';

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(ORDERS_KEY)) ?? null;
  } catch {
    return null;
  }
}

function writeStore(orders) {
  try {
    localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
  } catch {
    /* ignore: the data just will not persist */
  }
}

const branchById = (id) => MOCK_BRANCHES.find((b) => b.id === id);
const materialById = (id) => MOCK_MATERIALS.find((m) => m.id === id);
const supplierById = (id) => MOCK_SUPPLIERS.find((s) => s.id === id);

/** Shape the pages render (mock seed orders already look like this). */
function toPageOrder(o, showMoney) {
  const items = o.items.map((it) => {
    const base = {
      ingredientId: it.materialId,
      ingredientName: materialById(it.materialId)?.name ?? it.materialId,
      baseUnit: materialById(it.materialId)?.baseUnit ?? '',
      qty: Number(it.qty),
      receivedQty: Number(it.receivedQty ?? 0),
    };
    // Kitchen: quantities only, never prices — same as the inventory service.
    return showMoney ? { ...base, unitCost: Number(it.unitCost ?? 0) } : base;
  });
  const base = {
    id: o.id,
    number: o.number,
    supplierId: o.supplierId,
    supplierName: o.supplierName ?? supplierById(o.supplierId)?.name ?? '',
    branchId: o.branchId,
    branchName: branchById(o.branchId)?.name ?? '',
    status: o.status,
    statusLabel: PO_STATUS_META[o.status]?.label ?? o.status,
    expectedDate: o.expectedDate ?? null,
    notes: o.notes ?? null,
    items,
    itemsCount: items.length,
    createdAt: o.createdAt ?? null,
  };
  return showMoney
    ? { ...base, totalValue: items.reduce((sum, it) => sum + it.qty * (it.unitCost ?? 0), 0) }
    : base;
}

function getMockOrders() {
  let orders = readStore();
  if (!orders) {
    orders = MOCK_PURCHASE_ORDERS.map((o) => ({
      ...o,
      items: o.items.map((it) => ({ ...it })),
    }));
    writeStore(orders);
  }
  return orders;
}

function nextOrderNumber(orders) {
  const max = orders.reduce((acc, o) => {
    const n = Number(String(o.number).replace(/^PO-/, ''));
    return Number.isFinite(n) ? Math.max(acc, n) : acc;
  }, 1040);
  return `PO-${String(max + 1).padStart(4, '0')}`;
}

async function getPurchaseOrdersMock(filters = {}, role) {
  await delay();
  const showMoney = canSeeFinancials(role);
  const { branchId = BRANCH_ALL, status, search } = filters;
  const inBranch = (o) => branchId === BRANCH_ALL || o.branchId === branchId;

  const settled = getMockOrders()
    .filter(inBranch)
    .filter((o) => !status || o.status === status);
  const totalValue = showMoney
    ? settled.reduce((sum, o) => sum + o.items.reduce((s, it) => s + it.qty * (it.unitCost ?? 0), 0), 0)
    : null;

  const q = (search ?? '').trim();
  const visible = q
    ? settled.filter((o) => o.number.includes(q) || (o.supplierName ?? '').includes(q))
    : settled;

  return {
    orders: visible.map((o) => toPageOrder(o, showMoney)),
    ordersCount: settled.length,
    totalValue,
  };
}

async function getPurchaseOrderMock(id, role) {
  await delay();
  const order = getMockOrders().find((o) => String(o.id) === String(id));
  if (!order) throw new Error('طلب الشراء ده مش موجود.');
  return toPageOrder(order, canSeeFinancials(role));
}

async function createPurchaseOrderMock({ branchId, supplierId, expectedDate, notes, items }, role) {
  await delay();
  const orders = getMockOrders();
  const number = nextOrderNumber(orders);
  const order = {
    id: `po-${number.replace(/^PO-/, '')}`,
    number,
    supplierId,
    branchId,
    status: 'draft',
    expectedDate: expectedDate ?? null,
    notes: notes ?? null,
    createdAt: new Date().toISOString(),
    items: items.map((it) => ({ materialId: it.ingredientId, qty: it.qty, unitCost: it.unitCost, receivedQty: 0 })),
  };
  orders.unshift(order);
  writeStore(orders);
  return toPageOrder(order, canSeeFinancials(role));
}

async function sendPurchaseOrderMock(id, role) {
  await delay();
  const orders = getMockOrders();
  const order = orders.find((o) => String(o.id) === String(id));
  if (!order) throw new Error('طلب الشراء ده مش موجود.');
  if (order.status !== 'draft') throw new Error('طلب الشراء ده اتبعت قبل كده أو مش مسودة.');
  order.status = 'sent';
  writeStore(orders);
  return toPageOrder(order, canSeeFinancials(role));
}

async function updatePurchaseOrderMock(id, { supplierId, expectedDate, notes, items }, role) {
  await delay();
  const orders = getMockOrders();
  const order = orders.find((o) => String(o.id) === String(id));
  if (!order) throw new Error('طلب الشراء ده مش موجود.');
  // Draft-only, same as the server — a sent order cannot be edited.
  if (order.status !== 'draft') throw new Error('طلب الشراء ده مش مسودة — مينفعش يتعدّل بعد ما اتبعت.');
  if (supplierId !== undefined) order.supplierId = supplierId;
  if (expectedDate !== undefined) order.expectedDate = expectedDate ?? null;
  if (notes !== undefined) order.notes = notes ?? null;
  if (items !== undefined) {
    // The server replaces the items and resets received quantities.
    order.items = items.map((it) => ({
      materialId: it.ingredientId,
      qty: it.qty,
      unitCost: it.unitCost,
      receivedQty: 0,
    }));
  }
  writeStore(orders);
  return toPageOrder(order, canSeeFinancials(role));
}

async function deletePurchaseOrderMock(id, role) {
  await delay();
  const orders = getMockOrders();
  const order = orders.find((o) => String(o.id) === String(id));
  if (!order) throw new Error('طلب الشراء ده مش موجود.');
  if (order.status !== 'draft') throw new Error('طلب الشراء ده مش مسودة — مينفعش يتحذف بعد ما اتبعت.');
  writeStore(orders.filter((o) => String(o.id) !== String(id)));
}

/**
 * Apply a receipt to the mock orders: bump each line's receivedQty and
 * move the order to partially_received / received. Mirrors what the API
 * does for real (InventoryService::createReceipt). Used by receiptService.
 */
export function applyReceiptToMockOrder(purchaseOrderId, items) {
  const orders = getMockOrders();
  const order = orders.find((o) => String(o.id) === String(purchaseOrderId));
  if (!order) return;
  items.forEach((it) => {
    const line = order.items.find((l) => l.materialId === it.ingredientId);
    if (line) line.receivedQty = Number(line.receivedQty ?? 0) + Number(it.qty);
  });
  order.status = order.items.every((l) => Number(l.receivedQty) >= Number(l.qty))
    ? 'received'
    : 'partially_received';
  writeStore(orders);
}

/** Map one API order (snake_case) to the shape the pages render. */
function mapOrder(o, showMoney) {
  const items = (o.items ?? []).map((it) => {
    const base = {
      ingredientId: it.ingredient_id,
      ingredientName: it.ingredient_name ?? '',
      baseUnit: '',
      qty: Number(it.qty),
      receivedQty: Number(it.received_qty ?? 0),
    };
    // Kitchen: the server already omits unit_cost; keep the shape identical.
    return showMoney && it.unit_cost !== undefined
      ? { ...base, unitCost: Number(it.unit_cost) }
      : base;
  });
  const base = {
    id: o.id,
    number: o.number,
    supplierId: o.supplier_id,
    supplierName: o.supplier_name ?? '',
    branchId: o.branch_id,
    branchName: o.branch_name ?? '',
    status: o.status,
    statusLabel: o.status_label ?? PO_STATUS_META[o.status]?.label ?? o.status,
    expectedDate: o.expected_date ?? null,
    notes: o.notes ?? null,
    items,
    itemsCount: items.length,
    createdAt: o.created_at ?? null,
  };
  return showMoney && o.total_value !== undefined
    ? { ...base, totalValue: Number(o.total_value) }
    : base;
}

async function getPurchaseOrdersApi(filters = {}, role) {
  const { branchId = BRANCH_ALL, status, search } = filters;
  const params = { branch_id: branchId };
  if (status) params.status = status;
  const data = await apiRequest({ method: 'get', url: '/api/purchase-orders', params });
  const orders = (data.purchase_orders ?? []).map((o) => mapOrder(o, canSeeFinancials(role)));
  // The API has no number/supplier search; filter client-side like the mock does.
  const q = (search ?? '').trim();
  const visible = q
    ? orders.filter((o) => o.number.includes(q) || o.supplierName.includes(q))
    : orders;
  const showMoney = canSeeFinancials(role);
  return {
    orders: visible,
    ordersCount: orders.length,
    totalValue: showMoney ? orders.reduce((sum, o) => sum + (o.totalValue ?? 0), 0) : null,
  };
}

async function getPurchaseOrderApi(id, role) {
  const data = await apiRequest({ method: 'get', url: `/api/purchase-orders/${id}` });
  return mapOrder(data.purchase_order, canSeeFinancials(role));
}

async function createPurchaseOrderApi({ branchId, supplierId, expectedDate, notes, items }, role) {
  const data = await apiRequest(
    {
      method: 'post',
      url: '/api/purchase-orders',
      data: {
        supplier_id: supplierId,
        branch_id: branchId,
        expected_date: expectedDate ?? null,
        notes: notes ?? null,
        items: items.map((it) => ({
          ingredient_id: it.ingredientId,
          qty: it.qty,
          unit_cost: it.unitCost,
        })),
      },
    },
    { needsCsrf: true },
  );
  return mapOrder(data.purchase_order, canSeeFinancials(role));
}

async function sendPurchaseOrderApi(id, role) {
  const data = await apiRequest(
    { method: 'post', url: `/api/purchase-orders/${id}/send`, data: {} },
    { needsCsrf: true },
  );
  return mapOrder(data.purchase_order, canSeeFinancials(role));
}

async function updatePurchaseOrderApi(id, { supplierId, expectedDate, notes, items }, role) {
  const data = await apiRequest(
    {
      method: 'put',
      url: `/api/purchase-orders/${id}`,
      data: {
        ...(supplierId !== undefined ? { supplier_id: supplierId } : {}),
        ...(expectedDate !== undefined ? { expected_date: expectedDate ?? null } : {}),
        ...(notes !== undefined ? { notes: notes ?? null } : {}),
        ...(items !== undefined
          ? {
              items: items.map((it) => ({
                ingredient_id: it.ingredientId,
                qty: it.qty,
                unit_cost: it.unitCost,
              })),
            }
          : {}),
      },
    },
    { needsCsrf: true },
  );
  return mapOrder(data.purchase_order, canSeeFinancials(role));
}

async function deletePurchaseOrderApi(id, role) {
  await apiRequest({ method: 'delete', url: `/api/purchase-orders/${id}` }, { needsCsrf: true });
}

export async function getPurchaseOrders(filters = {}, role) {
  return API_URL ? getPurchaseOrdersApi(filters, role) : getPurchaseOrdersMock(filters, role);
}

export async function getPurchaseOrder(id, role) {
  return API_URL ? getPurchaseOrderApi(id, role) : getPurchaseOrderMock(id, role);
}

/** A new order is always a draft; the manager sends it from the list. */
export async function createPurchaseOrder(input, role) {
  return API_URL ? createPurchaseOrderApi(input, role) : createPurchaseOrderMock(input, role);
}

/** Draft → sent. Only a draft can be sent (the backend enforces it too). */
export async function sendPurchaseOrder(id, role) {
  return API_URL ? sendPurchaseOrderApi(id, role) : sendPurchaseOrderMock(id, role);
}

/** Draft-only: the server replaces the items and resets received quantities. */
export async function updatePurchaseOrder(id, input, role) {
  return API_URL ? updatePurchaseOrderApi(id, input, role) : updatePurchaseOrderMock(id, input, role);
}

/** Draft-only (the backend enforces it too). */
export async function deletePurchaseOrder(id, role) {
  return API_URL ? deletePurchaseOrderApi(id, role) : deletePurchaseOrderMock(id, role);
}
