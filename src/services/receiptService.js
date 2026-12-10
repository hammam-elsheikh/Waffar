/**
 * Receipt service — the Receiving pages call these functions only.
 *
 * - When `VITE_API_URL` is set, the Laravel API answers
 *   (`GET /receipts`, `GET /receipts/:id`, `POST /receipts`) and the
 *   snake_case response is mapped to the camelCase shape the pages render.
 *   The server already strips prices/costs for kitchen staff (spec §3.2);
 *   the mapper keeps the same stripping as a UX layer, so the page shape
 *   is identical in both modes. A receipt against a purchase order moves
 *   the order to partially_received / received on the server.
 * - Otherwise the mock implementation answers from an in-memory store
 *   (localStorage-backed, seeded from the frozen mock constants), so the
 *   frontend works with zero backend for development and demos. Mock stock
 *   is static, so a mock receipt only changes the receipt list and the
 *   linked order's received quantities — like the waste service notes.
 */
import { API_URL, apiRequest } from './api/client.js';
import { BRANCH_ALL, MOCK_MATERIALS, MOCK_RECEIPTS, MOCK_SUPPLIERS } from './mockDashboardData.js';
import { MOCK_BRANCHES } from './mockData.js';
import { applyReceiptToMockOrder } from './purchaseOrderService.js';
import { canSeeFinancials } from '../utils/permissions.js';

const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));

const RECEIPTS_KEY = 'waffer.mock.receipts';

function readStore() {
  try {
    return JSON.parse(localStorage.getItem(RECEIPTS_KEY)) ?? null;
  } catch {
    return null;
  }
}

function writeStore(receipts) {
  try {
    localStorage.setItem(RECEIPTS_KEY, JSON.stringify(receipts));
  } catch {
    /* ignore: the data just will not persist */
  }
}

const branchById = (id) => MOCK_BRANCHES.find((b) => b.id === id);
const materialById = (id) => MOCK_MATERIALS.find((m) => m.id === id);
const supplierById = (id) => MOCK_SUPPLIERS.find((s) => s.id === id);

/** Shape the pages render (mock seed receipts already look like this). */
function toPageReceipt(r, showMoney) {
  const items = r.items.map((it) => {
    const base = {
      ingredientId: it.materialId,
      ingredientName: materialById(it.materialId)?.name ?? it.materialId,
      baseUnit: materialById(it.materialId)?.baseUnit ?? '',
      batchId: it.batchId ?? null,
      qty: Number(it.qty),
      expiryDate: it.expiryDate ?? null,
    };
    // Kitchen: quantities only, never prices — same as the inventory service.
    return showMoney ? { ...base, unitCost: Number(it.unitCost ?? 0) } : base;
  });
  const base = {
    id: r.id,
    purchaseOrderId: r.purchaseOrderId ?? null,
    purchaseOrderNumber: r.purchaseOrderNumber ?? null,
    supplierId: r.supplierId,
    supplierName: r.supplierName ?? supplierById(r.supplierId)?.name ?? '',
    branchId: r.branchId,
    branchName: branchById(r.branchId)?.name ?? '',
    receivedBy: r.receivedBy ?? '',
    notes: r.notes ?? null,
    items,
    itemsCount: items.length,
    createdAt: r.createdAt ?? null,
  };
  return showMoney
    ? { ...base, totalValue: items.reduce((sum, it) => sum + it.qty * (it.unitCost ?? 0), 0) }
    : base;
}

function getMockReceipts() {
  let receipts = readStore();
  if (!receipts) {
    receipts = MOCK_RECEIPTS.map((r) => ({ ...r, items: r.items.map((it) => ({ ...it })) }));
    writeStore(receipts);
  }
  return receipts;
}

async function getReceiptsMock(filters = {}, role) {
  await delay();
  const showMoney = canSeeFinancials(role);
  const { branchId = BRANCH_ALL, search } = filters;
  const inBranch = (r) => branchId === BRANCH_ALL || r.branchId === branchId;

  const settled = getMockReceipts().filter(inBranch);
  const totalValue = showMoney
    ? settled.reduce((sum, r) => sum + r.items.reduce((s, it) => s + it.qty * (it.unitCost ?? 0), 0), 0)
    : null;

  const q = (search ?? '').trim();
  const visible = q
    ? settled.filter((r) => (r.purchaseOrderNumber ?? '').includes(q) || (r.supplierName ?? supplierById(r.supplierId)?.name ?? '').includes(q))
    : settled;

  return {
    receipts: visible.map((r) => toPageReceipt(r, showMoney)),
    receiptsCount: settled.length,
    totalValue,
  };
}

async function getReceiptMock(id, role) {
  await delay();
  const receipt = getMockReceipts().find((r) => String(r.id) === String(id));
  if (!receipt) throw new Error('الاستلام ده مش موجود.');
  return toPageReceipt(receipt, canSeeFinancials(role));
}

async function createReceiptMock({ purchaseOrderId, purchaseOrderNumber, supplierId, branchId, notes, items, receivedBy }, role) {
  await delay();
  const receipts = getMockReceipts();
  const receipt = {
    id: `r-${receipts.length + 1}`,
    purchaseOrderId: purchaseOrderId ?? null,
    purchaseOrderNumber: purchaseOrderNumber ?? null,
    supplierId,
    branchId,
    receivedBy: receivedBy ?? 'أنت',
    createdAt: new Date().toISOString(),
    notes: notes ?? null,
    items: items.map((it) => ({
      materialId: it.ingredientId,
      qty: it.qty,
      unitCost: it.unitCost,
      expiryDate: it.expiryDate ?? null,
      batchId: null,
    })),
  };
  receipts.unshift(receipt);
  writeStore(receipts);
  if (purchaseOrderId) {
    applyReceiptToMockOrder(purchaseOrderId, items);
  }
  return toPageReceipt(receipt, canSeeFinancials(role));
}

/** Map one API receipt (snake_case) to the shape the pages render. */
function mapReceipt(r, showMoney) {
  const items = (r.items ?? []).map((it) => {
    const base = {
      ingredientId: it.ingredient_id,
      ingredientName: it.ingredient_name ?? '',
      baseUnit: '',
      batchId: it.batch_id ?? null,
      qty: Number(it.qty),
      expiryDate: it.expiry_date ?? null,
    };
    // Kitchen: the server already omits unit_cost; keep the shape identical.
    return showMoney && it.unit_cost !== undefined
      ? { ...base, unitCost: Number(it.unit_cost) }
      : base;
  });
  const base = {
    id: r.id,
    purchaseOrderId: r.purchase_order_id ?? null,
    purchaseOrderNumber: r.purchase_order_number ?? null,
    supplierId: r.supplier_id,
    supplierName: r.supplier_name ?? '',
    branchId: r.branch_id,
    branchName: r.branch_name ?? '',
    receivedBy: r.received_by ?? '',
    notes: r.notes ?? null,
    items,
    itemsCount: items.length,
    createdAt: r.created_at ?? null,
  };
  return showMoney && r.total_value !== undefined
    ? { ...base, totalValue: Number(r.total_value) }
    : base;
}

async function getReceiptsApi(filters = {}, role) {
  const { branchId = BRANCH_ALL, search } = filters;
  const data = await apiRequest({ method: 'get', url: '/api/receipts', params: { branch_id: branchId } });
  const receipts = (data.receipts ?? []).map((r) => mapReceipt(r, canSeeFinancials(role)));
  // The API has no PO/supplier search; filter client-side like the mock does.
  const q = (search ?? '').trim();
  const visible = q
    ? receipts.filter((r) => (r.purchaseOrderNumber ?? '').includes(q) || r.supplierName.includes(q))
    : receipts;
  const showMoney = canSeeFinancials(role);
  return {
    receipts: visible,
    receiptsCount: receipts.length,
    totalValue: showMoney ? receipts.reduce((sum, r) => sum + (r.totalValue ?? 0), 0) : null,
  };
}

async function getReceiptApi(id, role) {
  const data = await apiRequest({ method: 'get', url: `/api/receipts/${id}` });
  return mapReceipt(data.receipt, canSeeFinancials(role));
}

async function createReceiptApi({ purchaseOrderId, supplierId, branchId, notes, items }, role) {
  const data = await apiRequest(
    {
      method: 'post',
      url: '/api/receipts',
      data: {
        purchase_order_id: purchaseOrderId ?? null,
        supplier_id: supplierId,
        branch_id: branchId,
        notes: notes ?? null,
        items: items.map((it) => ({
          ingredient_id: it.ingredientId,
          qty: it.qty,
          unit_cost: it.unitCost,
          expiry_date: it.expiryDate ?? null,
        })),
      },
    },
    { needsCsrf: true },
  );
  return mapReceipt(data.receipt, canSeeFinancials(role));
}

export async function getReceipts(filters = {}, role) {
  return API_URL ? getReceiptsApi(filters, role) : getReceiptsMock(filters, role);
}

export async function getReceipt(id, role) {
  return API_URL ? getReceiptApi(id, role) : getReceiptMock(id, role);
}

/**
 * Record a receipt. One batch per item is opened by the server (or the
 * mock order's received quantities move); a linked order goes to
 * partially_received / received. Expiry date is optional per item.
 */
export async function createReceipt(input, role) {
  return API_URL ? createReceiptApi(input, role) : createReceiptMock(input, role);
}
