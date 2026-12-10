/**
 * Inventory service — the Inventory page calls getInventory() only.
 *
 * - When `VITE_API_URL` is set, the Laravel API answers
 *   (`GET /api/inventory?branch_id=`) and the snake_case response is mapped
 *   to the camelCase shape the page renders. The server already strips
 *   prices/costs for kitchen staff (spec §3.2); the mapper keeps the same
 *   stripping as a UX layer, so the page shape is identical in both modes.
 * - Otherwise the mock implementation answers, so the frontend works with
 *   zero backend for development and demos.
 */
import { API_URL, apiRequest } from './api/client.js';
import { BRANCH_ALL, MOCK_BATCHES, MOCK_MATERIALS } from './mockDashboardData.js';
import { MOCK_BRANCHES } from './mockData.js';
import {
  batchStatus,
  daysUntil,
  inventoryValue,
  isBelowPar,
  materialStock,
} from '../utils/dashboard.js';
import { canSeeFinancials } from '../utils/permissions.js';

const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));

const inBranch = (branchId) => (item) => branchId === BRANCH_ALL || item.branchId === branchId;
const branchById = (id) => MOCK_BRANCHES.find((b) => b.id === id);
const materialById = (id) => MOCK_MATERIALS.find((m) => m.id === id);

const SOON_DAYS = 14;

function materialHasExpiringSoon(batches) {
  return batches.some((b) => {
    const left = daysUntil(b.expiryDate);
    return left >= 0 && left <= SOON_DAYS;
  });
}

async function getInventoryMock(branchId = BRANCH_ALL, role) {
  await delay();
  const showMoney = canSeeFinancials(role);
  const batches = MOCK_BATCHES.filter(inBranch(branchId));
  const branchName = branchId === BRANCH_ALL ? 'كل الفروع' : branchById(branchId)?.name ?? '';

  const materials = MOCK_MATERIALS.filter((m) => batches.some((b) => b.materialId === m.id)).map((m) => {
    const materialBatches = batches
      .filter((b) => b.materialId === m.id)
      .sort((a, b) => new Date(a.expiryDate) - new Date(b.expiryDate))
      .map((b) => {
        const base = {
          id: b.id,
          branchId: b.branchId,
          branchName: branchById(b.branchId)?.name ?? '',
          qtyRemaining: b.qtyRemaining,
          expiryDate: b.expiryDate,
          daysLeft: daysUntil(b.expiryDate),
          status: batchStatus(b),
        };
        // Kitchen: strip the batch cost, same as the kitchen dashboard.
        return showMoney ? { ...base, unitCost: b.unitCost } : base;
      });
    const stock = materialStock(m.id, batches);
    const base = {
      id: m.id,
      name: m.name,
      category: m.category,
      baseUnit: m.baseUnit,
      parLevel: m.parLevel,
      stock,
      belowPar: isBelowPar(m, batches),
      expiringSoon: materialHasExpiringSoon(materialBatches),
      batches: materialBatches,
    };
    // Kitchen: strip the material cost and return no money total.
    return showMoney
      ? { ...base, unitCost: m.unitCost, value: inventoryValue(materialBatches) }
      : base;
  });

  return {
    branchId,
    branchName,
    showMoney,
    showBranchNames: branchId === BRANCH_ALL,
    materials,
    materialsCount: materials.length,
    batchesCount: batches.length,
    belowParCount: materials.filter((m) => m.belowPar).length,
    expiringSoonCount: materials.filter((m) => m.expiringSoon).length,
    totalValue: showMoney ? inventoryValue(batches) : null,
  };
}

/** Map one API batch (snake_case) to the shape the Inventory page renders. */
function mapBatch(b, showMoney) {
  const base = {
    id: b.id,
    branchId: b.branch_id,
    branchName: b.branch_name ?? '',
    qtyRemaining: Number(b.qty_remaining),
    expiryDate: b.expiry_date,
    daysLeft: Number(b.days_left),
    status: b.status,
  };
  // Kitchen: the server already omits unit_cost; keep the shape identical.
  return showMoney && b.unit_cost !== undefined
    ? { ...base, unitCost: Number(b.unit_cost) }
    : base;
}

/** Map one API material (snake_case) to the shape the Inventory page renders. */
function mapMaterial(m, showMoney) {
  const base = {
    id: m.id,
    name: m.name,
    category: m.category,
    baseUnit: m.base_unit,
    parLevel: Number(m.par_level),
    stock: Number(m.stock),
    belowPar: Boolean(m.below_par),
    expiringSoon: Boolean(m.expiring_soon),
    batches: (m.batches ?? []).map((b) => mapBatch(b, showMoney)),
  };
  return showMoney && m.unit_cost !== undefined
    ? { ...base, unitCost: Number(m.unit_cost), value: Number(m.value) }
    : base;
}

async function getInventoryApi(branchId = BRANCH_ALL, role) {
  const data = await apiRequest({
    method: 'get',
    url: '/api/inventory',
    params: { branch_id: branchId },
  });
  const inv = data?.inventory ?? data;
  const showMoney = canSeeFinancials(role) && inv.show_money !== false;

  return {
    branchId: inv.branch_id ?? BRANCH_ALL,
    branchName: inv.branch_name ?? '',
    showMoney,
    showBranchNames: Boolean(inv.show_branch_names),
    materials: (inv.materials ?? []).map((m) => mapMaterial(m, showMoney)),
    materialsCount: Number(inv.materials_count ?? inv.materials?.length ?? 0),
    batchesCount: Number(inv.batches_count ?? 0),
    belowParCount: Number(inv.below_par_count ?? 0),
    expiringSoonCount: Number(inv.expiring_soon_count ?? 0),
    totalValue: showMoney && inv.total_value !== null && inv.total_value !== undefined
      ? Number(inv.total_value)
      : null,
  };
}

export async function getInventory(branchId = BRANCH_ALL, role) {
  return API_URL ? getInventoryApi(branchId, role) : getInventoryMock(branchId, role);
}
