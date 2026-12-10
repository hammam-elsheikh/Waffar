/**
 * Report service — the Reports page calls these functions only.
 *
 * - When `VITE_API_URL` is set, the Laravel API answers
 *   (`GET /reports/{type}?format=json|csv|pdf`) and the JSON report
 *   (`{title, columns, rows, totals}`) is mapped to the camelCase shape
 *   the page renders. CSV/PDF downloads come from the same endpoint as
 *   files. Kitchen staff get 403 on every report — the server enforces
 *   it, and the mock throws the same way.
 * - Otherwise the mock implementation builds the same report shape from
 *   the mock data (materials, batches, waste, sales, receipts), so the
 *   frontend works with zero backend for development and demos. CSV
 *   export in mock mode is built client-side from the report data; PDF
 *   export needs the server.
 */
import { api, API_URL, apiRequest } from './api/client.js';
import {
  BRANCH_ALL,
  MOCK_BATCHES,
  MOCK_MATERIALS,
  MOCK_MENU_ITEMS,
  MOCK_PURCHASE_ORDERS,
  MOCK_RECEIPTS,
  MOCK_RECIPES,
  MOCK_SALES,
  MOCK_SUPPLIERS,
  MOCK_WASTE_RECORDS,
  WASTE_REASONS,
} from './mockDashboardData.js';
import { MOCK_BRANCHES } from './mockData.js';
import { batchStatus, daysUntil, inventoryValue, isBelowPar, materialStock } from '../utils/dashboard.js';
import { canSeeFinancials } from '../utils/permissions.js';
import { reportToCsv } from '../utils/reports.js';

const delay = (ms = 350) => new Promise((resolve) => setTimeout(resolve, ms));

const SALES_KEY = 'waffer.mock.sales';

/** Sales the mock reports read (localStorage store when the user added any). */
function mockSales() {
  try {
    return JSON.parse(localStorage.getItem(SALES_KEY)) ?? MOCK_SALES;
  } catch {
    return MOCK_SALES;
  }
}

const branchById = (id) => MOCK_BRANCHES.find((b) => b.id === id);
const materialById = (id) => MOCK_MATERIALS.find((m) => m.id === id);
const menuItemById = (id) => MOCK_MENU_ITEMS.find((m) => m.id === id);
const inBranch = (branchId) => (item) => branchId === BRANCH_ALL || item.branchId === branchId;
const yesNo = (value) => (value ? 'نعم' : 'لا');

function defaultPeriod() {
  const to = new Date();
  const from = new Date();
  from.setDate(from.getDate() - 30);
  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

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

function inventoryReportMock(branchId) {
  const batches = MOCK_BATCHES.filter(inBranch(branchId));
  const rows = MOCK_MATERIALS.filter((m) => batches.some((b) => b.materialId === m.id)).map((m) => {
    const materialBatches = batches.filter((b) => b.materialId === m.id);
    const stock = materialStock(m.id, batches);
    const belowPar = isBelowPar(m, batches);
    const expiringSoon = materialBatches.some((b) => {
      const left = daysUntil(b.expiryDate);
      return left >= 0 && left <= 14;
    });
    return {
      ingredientId: m.id,
      ingredientName: m.name,
      category: m.category,
      unit: m.baseUnit,
      stock: Math.round(stock * 1000) / 1000,
      parLevel: m.parLevel,
      belowPar: yesNo(belowPar),
      expiringSoon: yesNo(expiringSoon),
      value: Math.round(inventoryValue(materialBatches) * 100) / 100,
    };
  });
  return {
    title: 'تقرير المخزون',
    branchId,
    branchName: branchId === BRANCH_ALL ? 'كل الفروع' : branchById(branchId)?.name ?? '',
    columns: {
      ingredientName: 'الخامة',
      category: 'الفئة',
      unit: 'الوحدة',
      stock: 'المخزون',
      parLevel: 'الحد الأدنى',
      belowPar: 'تحت الحد',
      expiringSoon: 'قرب ينتهي',
      value: 'القيمة (ج)',
    },
    rows,
    totals: {
      materialsCount: rows.length,
      batchesCount: batches.length,
      belowParCount: rows.filter((r) => r.belowPar === 'نعم').length,
      expiringSoonCount: rows.filter((r) => r.expiringSoon === 'نعم').length,
      totalValue: Math.round(rows.reduce((sum, r) => sum + r.value, 0) * 100) / 100,
    },
  };
}

function wasteReportMock(branchId, from, to) {
  const records = MOCK_WASTE_RECORDS.filter(inBranch(branchId)).filter(
    (r) => r.status === 'approved' && r.date.slice(0, 10) >= from && r.date.slice(0, 10) <= to,
  );
  const groupBy = (keyFn, nameFn) => {
    const groups = new Map();
    records.forEach((r) => {
      const key = keyFn(r);
      const group = groups.get(key) ?? { section: '', name: nameFn(r), records: 0, qty: 0, value: 0 };
      group.records += 1;
      group.qty = Math.round((group.qty + r.qty) * 1000) / 1000;
      group.value = Math.round((group.value + r.qty * r.unitCost) * 100) / 100;
      groups.set(key, group);
    });
    return [...groups.values()];
  };
  const byReason = groupBy(
    (r) => r.reason,
    (r) => WASTE_REASONS[r.reason.toUpperCase()]?.label ?? r.reason,
  ).map((g) => ({ ...g, section: 'حسب السبب' }));
  const byMaterial = groupBy(
    (r) => r.materialId,
    (r) => materialById(r.materialId)?.name ?? r.materialId,
  ).map((g) => ({ ...g, section: 'حسب الخامة' }));
  return {
    title: 'تقرير الهدر',
    branchId,
    from,
    to,
    columns: {
      section: 'التقسيم',
      name: 'الاسم',
      records: 'عدد السجلات',
      qty: 'الكمية',
      value: 'القيمة (ج)',
    },
    rows: [...byReason, ...byMaterial],
    totals: {
      recordsCount: records.length,
      totalValue: Math.round(records.reduce((sum, r) => sum + r.qty * r.unitCost, 0) * 100) / 100,
    },
  };
}

function expiryReportMock(branchId, days) {
  const rows = MOCK_BATCHES.filter(inBranch(branchId))
    .map((b) => ({ batch: b, left: daysUntil(b.expiryDate) }))
    .filter(({ left }) => left >= 0 && left <= days)
    .sort((a, b) => a.left - b.left)
    .map(({ batch: b, left }) => ({
      ingredientName: materialById(b.materialId)?.name ?? b.materialId,
      batchId: b.id,
      branchName: branchById(b.branchId)?.name ?? '',
      qtyRemaining: b.qtyRemaining,
      unit: materialById(b.materialId)?.baseUnit ?? '',
      expiryDate: b.expiryDate.slice(0, 10),
      daysLeft: left,
      status: batchStatus(b),
    }));
  return {
    title: 'تقرير الصلاحية',
    branchId,
    days,
    columns: {
      ingredientName: 'الخامة',
      batchId: 'الدفعة',
      branchName: 'الفرع',
      qtyRemaining: 'المتبقي',
      unit: 'الوحدة',
      expiryDate: 'تاريخ الانتهاء',
      daysLeft: 'الأيام المتبقية',
      status: 'الحالة',
    },
    rows,
    totals: { batchesCount: rows.length },
  };
}

function varianceReportMock(branchId, from, to) {
  const sales = mockSales().filter(inBranch(branchId)).filter((s) => s.soldOn >= from && s.soldOn <= to);
  const waste = MOCK_WASTE_RECORDS.filter(inBranch(branchId)).filter(
    (r) => r.status === 'approved' && r.date.slice(0, 10) >= from && r.date.slice(0, 10) <= to,
  );
  const batches = MOCK_BATCHES.filter(inBranch(branchId));
  // Theoretical consumption per material from sales × active recipes.
  const consumption = new Map();
  sales.forEach((s) => {
    const recipe = MOCK_RECIPES.find((r) => r.menuItemId === s.menuItemId && r.isActive);
    (recipe?.items ?? []).forEach((it) => {
      consumption.set(it.materialId, (consumption.get(it.materialId) ?? 0) + it.qty * s.qty);
    });
  });
  // The mock has no opening balances, so it assumes no receipts in the
  // period and derives the opening balance — variance is 0 by
  // construction. The live API computes real variances from movements.
  const rows = MOCK_MATERIALS.map((m) => {
    const theoretical = Math.round((consumption.get(m.id) ?? 0) * 1000) / 1000;
    const wasted = Math.round(waste.filter((r) => r.materialId === m.id).reduce((sum, r) => sum + r.qty, 0) * 1000) / 1000;
    const actual = Math.round(materialStock(m.id, batches) * 1000) / 1000;
    const opening = Math.round((actual + theoretical + wasted) * 1000) / 1000;
    return {
      ingredientName: m.name,
      unit: m.baseUnit,
      openingStock: opening,
      receipts: 0,
      theoreticalConsumption: theoretical,
      waste: wasted,
      theoreticalStock: actual,
      actualStock: actual,
      variance: 0,
      variancePct: 0,
      exceedsTolerance: 'لا',
    };
  }).filter((r) => r.openingStock !== 0 || r.theoreticalConsumption !== 0 || r.waste !== 0 || r.actualStock !== 0);
  return {
    title: 'تقرير الفروقات (الجرد)',
    branchId,
    from,
    to,
    columns: {
      ingredientName: 'الخامة',
      unit: 'الوحدة',
      openingStock: 'رصيد أول المدة',
      receipts: 'الوارد',
      theoreticalConsumption: 'الاستهلاك النظري',
      waste: 'الهدر',
      theoreticalStock: 'الرصيد النظري',
      actualStock: 'الرصيد الفعلي',
      variance: 'الفرق',
      variancePct: 'الفرق %',
      exceedsTolerance: 'خارج الحد',
    },
    rows,
    totals: { flaggedCount: rows.filter((r) => r.exceedsTolerance === 'نعم').length },
  };
}

function dishCostReportMock(branchId) {
  const rows = MOCK_MENU_ITEMS.map((item) => {
    const cost = mockDishCost(item.id);
    const margin = cost === null ? null : Math.round((item.price - cost) * 100) / 100;
    return {
      menuItemId: item.id,
      menuItemName: item.name,
      category: item.category,
      recipeVersion: MOCK_RECIPES.find((r) => r.menuItemId === item.id && r.isActive)?.version ?? null,
      totalCost: cost,
      price: item.price,
      margin,
      marginPct: margin === null || item.price <= 0 ? null : Math.round((margin / item.price) * 10000) / 100,
      hasRecipe: yesNo(cost !== null),
    };
  });
  return {
    title: 'تقرير تكلفة الأطباق',
    branchId,
    columns: {
      menuItemName: 'الطبق',
      category: 'الفئة',
      recipeVersion: 'إصدار الوصفة',
      totalCost: 'التكلفة (ج)',
      price: 'السعر (ج)',
      margin: 'هامش الربح (ج)',
      marginPct: 'هامش الربح %',
      hasRecipe: 'له وصفة',
    },
    rows,
    totals: {
      itemsCount: rows.length,
      avgMarginPct: rows.length > 0
        ? Math.round((rows.reduce((sum, r) => sum + (r.marginPct ?? 0), 0) / rows.length) * 100) / 100
        : null,
    },
  };
}

function suppliersReportMock(branchId, from, to) {
  const orders = MOCK_PURCHASE_ORDERS.filter(inBranch(branchId));
  const receipts = MOCK_RECEIPTS.filter(inBranch(branchId));
  const rows = MOCK_SUPPLIERS.map((supplier) => {
    const supplierOrders = orders.filter((o) => o.supplierId === supplier.id);
    const supplierReceipts = receipts.filter((r) => r.supplierId === supplier.id);
    const orderedValue = supplierOrders.reduce(
      (sum, o) => sum + o.items.reduce((s, it) => s + it.qty * (it.unitCost ?? 0), 0),
      0,
    );
    const receivedValue = supplierReceipts.reduce(
      (sum, r) => sum + r.items.reduce((s, it) => s + it.qty * (it.unitCost ?? 0), 0),
      0,
    );
    return {
      supplierId: supplier.id,
      supplierName: supplier.name,
      ordersCount: supplierOrders.length,
      orderedValue: Math.round(orderedValue * 100) / 100,
      receiptsCount: supplierReceipts.length,
      receivedValue: Math.round(receivedValue * 100) / 100,
      pendingOrders: supplierOrders.filter((o) => ['draft', 'sent', 'partially_received'].includes(o.status)).length,
    };
  });
  return {
    title: 'تقرير الموردين',
    branchId,
    from,
    to,
    columns: {
      supplierName: 'المورد',
      ordersCount: 'عدد الطلبات',
      orderedValue: 'قيمة الطلبات (ج)',
      receiptsCount: 'عدد الاستلامات',
      receivedValue: 'قيمة المستلم (ج)',
      pendingOrders: 'طلبات معلّقة',
    },
    rows,
    totals: {
      orderedValue: Math.round(rows.reduce((sum, r) => sum + r.orderedValue, 0) * 100) / 100,
      receivedValue: Math.round(rows.reduce((sum, r) => sum + r.receivedValue, 0) * 100) / 100,
    },
  };
}

function branchesReportMock(from, to) {
  const rows = MOCK_BRANCHES.map((branch) => {
    const branchBatches = MOCK_BATCHES.filter((b) => b.branchId === branch.id);
    const branchSales = mockSales().filter((s) => s.branchId === branch.id && s.soldOn >= from && s.soldOn <= to);
    const branchWaste = MOCK_WASTE_RECORDS.filter(
      (r) => r.branchId === branch.id && r.status === 'approved' && r.date.slice(0, 10) >= from && r.date.slice(0, 10) <= to,
    );
    const revenue = branchSales.reduce((sum, s) => sum + s.totalPrice, 0);
    const cost = branchSales.reduce((sum, s) => sum + s.totalCost, 0);
    return {
      branchId: branch.id,
      branchName: branch.name,
      inventoryValue: Math.round(inventoryValue(branchBatches) * 100) / 100,
      salesRevenue: Math.round(revenue * 100) / 100,
      salesCost: Math.round(cost * 100) / 100,
      salesMargin: Math.round((revenue - cost) * 100) / 100,
      wasteValue: Math.round(branchWaste.reduce((sum, r) => sum + r.qty * r.unitCost, 0) * 100) / 100,
      salesRecords: branchSales.length,
    };
  });
  return {
    title: 'تقرير الفروع',
    from,
    to,
    columns: {
      branchName: 'الفرع',
      inventoryValue: 'قيمة المخزون (ج)',
      salesRevenue: 'إيراد المبيعات (ج)',
      salesCost: 'تكلفة المبيعات (ج)',
      salesMargin: 'هامش الربح (ج)',
      wasteValue: 'قيمة الهدر (ج)',
      salesRecords: 'عدد المبيعات',
    },
    rows,
    totals: {
      salesRevenue: Math.round(rows.reduce((sum, r) => sum + r.salesRevenue, 0) * 100) / 100,
      salesMargin: Math.round(rows.reduce((sum, r) => sum + r.salesMargin, 0) * 100) / 100,
      wasteValue: Math.round(rows.reduce((sum, r) => sum + r.wasteValue, 0) * 100) / 100,
    },
  };
}

const MOCK_BUILDERS = Object.freeze({
  inventory: ({ branchId }) => inventoryReportMock(branchId),
  waste: ({ branchId, from, to }) => wasteReportMock(branchId, from, to),
  expiry: ({ branchId, days }) => expiryReportMock(branchId, days),
  variance: ({ branchId, from, to }) => varianceReportMock(branchId, from, to),
  'dish-cost': ({ branchId }) => dishCostReportMock(branchId),
  suppliers: ({ branchId, from, to }) => suppliersReportMock(branchId, from, to),
  branches: ({ from, to }) => branchesReportMock(from, to),
});

/** Map one API report (snake_case) to the shape the page renders. */
function mapReport(type, report) {
  const columns = {};
  Object.entries(report.columns ?? {}).forEach(([key, label]) => {
    columns[key.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = label;
  });
  const rows = (report.rows ?? []).map((row) => {
    const mapped = {};
    Object.entries(row).forEach(([key, value]) => {
      mapped[key.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = value;
    });
    return mapped;
  });
  const totals = {};
  Object.entries(report.totals ?? {}).forEach(([key, value]) => {
    totals[key.replace(/_([a-z])/g, (_, c) => c.toUpperCase())] = value;
  });
  return {
    type,
    title: report.title ?? '',
    branchId: report.branch_id ?? null,
    branchName: report.branch_name ?? '',
    from: report.from ?? null,
    to: report.to ?? null,
    days: report.days ?? null,
    columns,
    rows,
    totals,
  };
}

async function getReportMock(type, params = {}, role) {
  await delay();
  if (!canSeeFinancials(role)) throw new Error('معندكش صلاحية تشوف التقارير.');
  const builder = MOCK_BUILDERS[type];
  if (!builder) throw new Error('التقرير ده مش موجود.');
  const period = defaultPeriod();
  const { branchId = BRANCH_ALL, from = period.from, to = period.to, days = 14 } = params;
  const report = builder({ branchId, from, to, days: Number(days) });
  return { type, ...report };
}

async function getReportApi(type, params = {}, role) {
  const { branchId = BRANCH_ALL, from, to, days } = params;
  const query = { branch_id: branchId };
  if (from) query.from = from;
  if (to) query.to = to;
  if (days !== undefined) query.days = days;
  const data = await apiRequest({ method: 'get', url: `/api/reports/${type}`, params: query });
  return mapReport(type, data.report);
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function downloadReportApi(type, format, params = {}, role) {
  const { branchId = BRANCH_ALL, from, to, days } = params;
  const query = { branch_id: branchId, format };
  if (from) query.from = from;
  if (to) query.to = to;
  if (days !== undefined) query.days = days;
  const response = await api.get(`/api/reports/${type}`, { params: query, responseType: 'blob' });
  const contentType = response.headers?.['content-type'] ?? '';
  if (contentType.includes('application/json')) {
    const text = await response.data.text();
    let message = 'تعذّر تنزيل التقرير.';
    try {
      message = JSON.parse(text)?.message ?? message;
    } catch {
      /* keep the default message */
    }
    throw new Error(message);
  }
  const today = new Date().toISOString().slice(0, 10);
  triggerDownload(response.data, `waffar-${type}-${today}.${format}`);
}

async function downloadReportMock(type, format, params = {}, role) {
  if (format === 'pdf') {
    throw new Error('تصدير PDF متاح بس لما السيرفر يكون متوصل — نزّل CSV دلوقتي.');
  }
  const report = await getReportMock(type, params, role);
  const csv = reportToCsv(report);
  const today = new Date().toISOString().slice(0, 10);
  triggerDownload(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `waffar-${type}-${today}.csv`);
}

export async function getReport(type, params = {}, role) {
  return API_URL ? getReportApi(type, params, role) : getReportMock(type, params, role);
}

/** Download the report as CSV or PDF from the API (CSV only in mock mode). */
export async function downloadReport(type, format, params = {}, role) {
  return API_URL
    ? downloadReportApi(type, format, params, role)
    : downloadReportMock(type, format, params, role);
}
