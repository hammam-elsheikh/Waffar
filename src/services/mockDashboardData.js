/**
 * Mock data for dashboards (Phase 2, frontend-only).
 * Dates are relative to "now" so the demo always looks alive.
 * DELETE / replace with API calls when the Laravel backend lands.
 * Money is EGP; quantities are in the material's base unit.
 */
import { MOCK_BRANCHES } from './mockData.js';

export const BRANCH_ALL = 'all';
export { MOCK_BRANCHES };

const daysFromNow = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
};
const daysAgo = (days, hours = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(d.getHours() - hours);
  return d.toISOString();
};

export const WASTE_REASONS = Object.freeze({
  EXPIRED: { id: 'expired', label: 'انتهاء الصلاحية' },
  DAMAGED: { id: 'damaged', label: 'تالف' },
  OVERPRODUCTION: { id: 'overproduction', label: 'إنتاج زائد' },
  PREP_ERROR: { id: 'prep_error', label: 'خطأ تحضير' },
  CUSTOMER_RETURN: { id: 'customer_return', label: 'مرتجع عميل' },
});

export const MOCK_MATERIALS = [
  { id: 'm-chicken', name: 'دجاج صدور', category: 'لحوم ودواجن', baseUnit: 'كجم', parLevel: 20, unitCost: 180 },
  { id: 'm-beef', name: 'لحم بقري مفروم', category: 'لحوم ودواجن', baseUnit: 'كجم', parLevel: 10, unitCost: 320 },
  { id: 'm-tomato', name: 'طماطم', category: 'خضار', baseUnit: 'كجم', parLevel: 20, unitCost: 18 },
  { id: 'm-onion', name: 'بصل', category: 'خضار', baseUnit: 'كجم', parLevel: 20, unitCost: 15 },
  { id: 'm-potato', name: 'بطاطس', category: 'خضار', baseUnit: 'كجم', parLevel: 30, unitCost: 12 },
  { id: 'm-mozzarella', name: 'جبنة موزاريلا', category: 'ألبان وأجبان', baseUnit: 'كجم', parLevel: 10, unitCost: 240 },
  { id: 'm-milk', name: 'لبن', category: 'ألبان وأجبان', baseUnit: 'لتر', parLevel: 10, unitCost: 30 },
  { id: 'm-rice', name: 'أرز بسمتي', category: 'بقوليات وحبوب', baseUnit: 'كجم', parLevel: 40, unitCost: 55 },
  { id: 'm-flour', name: 'دقيق', category: 'بقوليات وحبوب', baseUnit: 'كجم', parLevel: 25, unitCost: 22 },
  { id: 'm-oil', name: 'زيت دوار الشمس', category: 'زيوت وصلصات', baseUnit: 'لتر', parLevel: 15, unitCost: 85 },
  { id: 'm-bun', name: 'خبز برجر', category: 'مخبوزات', baseUnit: 'قطعة', parLevel: 100, unitCost: 4 },
  { id: 'm-egg', name: 'بيض', category: 'ألبان وأجبان', baseUnit: 'قطعة', parLevel: 120, unitCost: 5 },
];

export const MOCK_SUPPLIERS = [
  { id: 's-nile', name: 'شركة النيل للتوريدات', phone: '01012345678', email: 'sales@nile-supply.example' },
  { id: 's-delta', name: 'مزارع الدلتا للخضار', phone: '01023456789', email: 'orders@delta-farms.example' },
  { id: 's-rif', name: 'ألبان الريف', phone: '01034567890', email: 'info@rif-dairy.example' },
  { id: 's-nour', name: 'مخابز النور', phone: '01045678901', email: 'bakery@nour.example' },
];

export const MOCK_MENU_ITEMS = [
  { id: 'd-chicken-burger', name: 'تشيكن برجر', category: 'برجر', price: 120 },
  { id: 'd-beef-burger', name: 'برجر لحم', category: 'برجر', price: 150 },
  { id: 'd-shawarma', name: 'شاورما فراخ', category: 'ساندوتشات', price: 110 },
  { id: 'd-alfredo', name: 'مكرونة ألفريدو', category: 'مكرونة', price: 95 },
  { id: 'd-caesar', name: 'سلطة سيزار', category: 'سلطات', price: 70 },
  { id: 'd-fries', name: 'بطاطس مقلية', category: 'إضافات', price: 45 },
];

/**
 * Version 1 recipes for the 6 menu items — the same recipes the backend
 * seed stores. The chicken burger uses exactly 0.2 kg chicken (the spec
 * §13 demo scenario depends on it: 500 burgers = 100 kg chicken).
 */
export const MOCK_RECIPES = [
  {
    id: 'r-chicken-burger-v1', menuItemId: 'd-chicken-burger', version: 1, isActive: true,
    createdBy: 'مالك المطعم', createdAt: daysAgo(10),
    items: [
      { materialId: 'm-chicken', qty: 0.2 },
      { materialId: 'm-bun', qty: 1 },
      { materialId: 'm-tomato', qty: 0.05 },
      { materialId: 'm-onion', qty: 0.03 },
    ],
  },
  {
    id: 'r-beef-burger-v1', menuItemId: 'd-beef-burger', version: 1, isActive: true,
    createdBy: 'مالك المطعم', createdAt: daysAgo(10),
    items: [
      { materialId: 'm-beef', qty: 0.2 },
      { materialId: 'm-bun', qty: 1 },
      { materialId: 'm-mozzarella', qty: 0.05 },
      { materialId: 'm-tomato', qty: 0.05 },
    ],
  },
  {
    id: 'r-shawarma-v1', menuItemId: 'd-shawarma', version: 1, isActive: true,
    createdBy: 'مالك المطعم', createdAt: daysAgo(10),
    items: [
      { materialId: 'm-chicken', qty: 0.25 },
      { materialId: 'm-onion', qty: 0.05 },
      { materialId: 'm-tomato', qty: 0.05 },
    ],
  },
  {
    id: 'r-alfredo-v1', menuItemId: 'd-alfredo', version: 1, isActive: true,
    createdBy: 'مالك المطعم', createdAt: daysAgo(10),
    items: [
      { materialId: 'm-milk', qty: 0.2 },
      { materialId: 'm-mozzarella', qty: 0.1 },
      { materialId: 'm-chicken', qty: 0.1 },
      { materialId: 'm-flour', qty: 0.05 },
    ],
  },
  {
    id: 'r-caesar-v1', menuItemId: 'd-caesar', version: 1, isActive: true,
    createdBy: 'مالك المطعم', createdAt: daysAgo(10),
    items: [
      { materialId: 'm-chicken', qty: 0.15 },
      { materialId: 'm-mozzarella', qty: 0.05 },
      { materialId: 'm-egg', qty: 1 },
      { materialId: 'm-tomato', qty: 0.05 },
    ],
  },
  {
    id: 'r-fries-v1', menuItemId: 'd-fries', version: 1, isActive: true,
    createdBy: 'مالك المطعم', createdAt: daysAgo(10),
    items: [
      { materialId: 'm-potato', qty: 0.3 },
      { materialId: 'm-oil', qty: 0.05 },
    ],
  },
];

// Batches: qtyRemaining is what is actually on the shelf (FEFO order = expiry).
export const MOCK_BATCHES = [
  // --- Tanta ---
  { id: 'b-01', materialId: 'm-chicken', branchId: 'br-tanta', qtyRemaining: 12, unitCost: 180, expiryDate: daysFromNow(2), supplierId: 's-nile' },
  { id: 'b-02', materialId: 'm-chicken', branchId: 'br-tanta', qtyRemaining: 18, unitCost: 175, expiryDate: daysFromNow(6), supplierId: 's-nile' },
  { id: 'b-03', materialId: 'm-beef', branchId: 'br-tanta', qtyRemaining: 14, unitCost: 320, expiryDate: daysFromNow(4), supplierId: 's-nile' },
  { id: 'b-04', materialId: 'm-tomato', branchId: 'br-tanta', qtyRemaining: 22, unitCost: 18, expiryDate: daysFromNow(5), supplierId: 's-delta' },
  { id: 'b-05', materialId: 'm-onion', branchId: 'br-tanta', qtyRemaining: 26, unitCost: 15, expiryDate: daysFromNow(12), supplierId: 's-delta' },
  { id: 'b-06', materialId: 'm-potato', branchId: 'br-tanta', qtyRemaining: 34, unitCost: 12, expiryDate: daysFromNow(18), supplierId: 's-delta' },
  { id: 'b-07', materialId: 'm-mozzarella', branchId: 'br-tanta', qtyRemaining: 9, unitCost: 240, expiryDate: daysFromNow(7), supplierId: 's-rif' },
  { id: 'b-08', materialId: 'm-milk', branchId: 'br-tanta', qtyRemaining: 8, unitCost: 30, expiryDate: daysFromNow(3), supplierId: 's-rif' },
  { id: 'b-09', materialId: 'm-rice', branchId: 'br-tanta', qtyRemaining: 42, unitCost: 55, expiryDate: daysFromNow(60), supplierId: 's-nile' },
  { id: 'b-10', materialId: 'm-flour', branchId: 'br-tanta', qtyRemaining: 28, unitCost: 22, expiryDate: daysFromNow(45), supplierId: 's-nile' },
  { id: 'b-11', materialId: 'm-oil', branchId: 'br-tanta', qtyRemaining: 16, unitCost: 85, expiryDate: daysFromNow(90), supplierId: 's-nile' },
  { id: 'b-12', materialId: 'm-bun', branchId: 'br-tanta', qtyRemaining: 60, unitCost: 4, expiryDate: daysFromNow(9), supplierId: 's-nour' },
  { id: 'b-13', materialId: 'm-egg', branchId: 'br-tanta', qtyRemaining: 140, unitCost: 5, expiryDate: daysFromNow(14), supplierId: 's-rif' },
  // --- Mahalla ---
  { id: 'b-21', materialId: 'm-chicken', branchId: 'br-mahalla', qtyRemaining: 16, unitCost: 180, expiryDate: daysFromNow(4), supplierId: 's-nile' },
  { id: 'b-22', materialId: 'm-beef', branchId: 'br-mahalla', qtyRemaining: 11, unitCost: 320, expiryDate: daysFromNow(6), supplierId: 's-nile' },
  { id: 'b-23', materialId: 'm-tomato', branchId: 'br-mahalla', qtyRemaining: 28, unitCost: 18, expiryDate: daysFromNow(8), supplierId: 's-delta' },
  { id: 'b-24', materialId: 'm-milk', branchId: 'br-mahalla', qtyRemaining: 12, unitCost: 30, expiryDate: daysFromNow(5), supplierId: 's-rif' },
  { id: 'b-25', materialId: 'm-rice', branchId: 'br-mahalla', qtyRemaining: 36, unitCost: 55, expiryDate: daysFromNow(55), supplierId: 's-nile' },
  { id: 'b-26', materialId: 'm-bun', branchId: 'br-mahalla', qtyRemaining: 90, unitCost: 4, expiryDate: daysFromNow(11), supplierId: 's-nour' },
  { id: 'b-27', materialId: 'm-potato', branchId: 'br-mahalla', qtyRemaining: 24, unitCost: 12, expiryDate: daysFromNow(15), supplierId: 's-delta' },
  { id: 'b-28', materialId: 'm-oil', branchId: 'br-mahalla', qtyRemaining: 14, unitCost: 85, expiryDate: daysFromNow(80), supplierId: 's-nile' },
];

export const MOCK_PURCHASE_ORDERS = [
  { id: 'po-1041', number: 'PO-1041', supplierId: 's-nile', branchId: 'br-tanta', status: 'sent', expectedDate: daysFromNow(1), items: [{ materialId: 'm-chicken', qty: 30, unitCost: 180, receivedQty: 0 }, { materialId: 'm-beef', qty: 15, unitCost: 320, receivedQty: 0 }] },
  { id: 'po-1040', number: 'PO-1040', supplierId: 's-delta', branchId: 'br-tanta', status: 'partially_received', expectedDate: daysFromNow(0), items: [{ materialId: 'm-tomato', qty: 40, unitCost: 18, receivedQty: 20 }, { materialId: 'm-onion', qty: 25, unitCost: 15, receivedQty: 10 }] },
  { id: 'po-1039', number: 'PO-1039', supplierId: 's-rif', branchId: 'br-mahalla', status: 'sent', expectedDate: daysFromNow(2), items: [{ materialId: 'm-milk', qty: 20, unitCost: 30, receivedQty: 0 }, { materialId: 'm-mozzarella', qty: 8, unitCost: 240, receivedQty: 0 }] },
  { id: 'po-1038', number: 'PO-1038', supplierId: 's-nour', branchId: 'br-tanta', status: 'draft', expectedDate: daysFromNow(3), items: [{ materialId: 'm-bun', qty: 200, unitCost: 4, receivedQty: 0 }] },
];

/**
 * Receipts: the one seeded receipt is the partial receipt of PO-1040
 * (tomato 20 kg + onion 10 kg = 510 ج) — the same numbers the backend
 * seed stores as PO-1040's received_qty, so mock and API agree.
 */
export const MOCK_RECEIPTS = [
  {
    id: 'r-1',
    purchaseOrderId: 'po-1040',
    purchaseOrderNumber: 'PO-1040',
    supplierId: 's-delta',
    branchId: 'br-tanta',
    receivedBy: 'سارة أمين المخزن',
    createdAt: daysAgo(0, 4),
    notes: null,
    items: [
      { materialId: 'm-tomato', qty: 20, unitCost: 18, expiryDate: daysFromNow(5), batchId: 'b-04' },
      { materialId: 'm-onion', qty: 10, unitCost: 15, expiryDate: daysFromNow(12), batchId: 'b-05' },
    ],
  },
];

export const MOCK_STOCK_COUNTS = [
  { id: 'sc-88', number: 'SC-88', branchId: 'br-tanta', status: 'pending_approval', date: daysAgo(0, 3), itemsCount: 5, totalDiffKg: -3.2 },
  { id: 'sc-87', number: 'SC-87', branchId: 'br-tanta', status: 'approved', date: daysAgo(1), itemsCount: 8, totalDiffKg: -1.1 },
  { id: 'sc-86', number: 'SC-86', branchId: 'br-mahalla', status: 'pending_approval', date: daysAgo(0, 6), itemsCount: 4, totalDiffKg: 0.8 },
];

// Waste this month (Tanta + Mahalla). Cost = qty × unitCost at the time.
export const MOCK_WASTE_RECORDS = [
  { id: 'w-01', branchId: 'br-tanta', materialId: 'm-chicken', qty: 7, unitCost: 180, reason: 'expired', date: daysAgo(2), recordedBy: 'سارة أمين المخزن', status: 'approved' },
  { id: 'w-02', branchId: 'br-tanta', materialId: 'm-milk', qty: 20, unitCost: 30, reason: 'expired', date: daysAgo(4), recordedBy: 'سارة أمين المخزن', status: 'approved' },
  { id: 'w-03', branchId: 'br-tanta', materialId: 'm-tomato', qty: 40, unitCost: 18, reason: 'expired', date: daysAgo(6), recordedBy: 'يوسف المطبخ', status: 'approved' },
  { id: 'w-04', branchId: 'br-tanta', materialId: 'm-bun', qty: 150, unitCost: 4, reason: 'expired', date: daysAgo(8), recordedBy: 'سارة أمين المخزن', status: 'approved' },
  { id: 'w-05', branchId: 'br-tanta', materialId: 'm-mozzarella', qty: 6, unitCost: 240, reason: 'expired', date: daysAgo(10), recordedBy: 'يوسف المطبخ', status: 'approved' },
  { id: 'w-06', branchId: 'br-tanta', materialId: 'm-potato', qty: 90, unitCost: 12, reason: 'expired', date: daysAgo(12), recordedBy: 'سارة أمين المخزن', status: 'approved' },
  { id: 'w-07', branchId: 'br-tanta', materialId: 'm-beef', qty: 5, unitCost: 320, reason: 'damaged', date: daysAgo(1), recordedBy: 'سارة أمين المخزن', status: 'pending' },
  { id: 'w-08', branchId: 'br-tanta', materialId: 'm-chicken', qty: 4, unitCost: 180, reason: 'damaged', date: daysAgo(3), recordedBy: 'يوسف المطبخ', status: 'approved' },
  { id: 'w-09', branchId: 'br-tanta', materialId: 'm-rice', qty: 10, unitCost: 55, reason: 'damaged', date: daysAgo(5), recordedBy: 'سارة أمين المخزن', status: 'approved' },
  { id: 'w-10', branchId: 'br-tanta', materialId: 'm-egg', qty: 120, unitCost: 5, reason: 'damaged', date: daysAgo(7), recordedBy: 'سارة أمين المخزن', status: 'approved' },
  { id: 'w-11', branchId: 'br-tanta', materialId: 'm-flour', qty: 25, unitCost: 22, reason: 'prep_error', date: daysAgo(0, 5), recordedBy: 'يوسف المطبخ', status: 'approved' },
  { id: 'w-12', branchId: 'br-tanta', materialId: 'm-oil', qty: 8, unitCost: 85, reason: 'prep_error', date: daysAgo(1, 2), recordedBy: 'يوسف المطبخ', status: 'approved' },
  { id: 'w-13', branchId: 'br-tanta', materialId: 'm-tomato', qty: 30, unitCost: 18, reason: 'prep_error', date: daysAgo(2, 4), recordedBy: 'يوسف المطبخ', status: 'approved' },
  { id: 'w-14', branchId: 'br-tanta', materialId: 'm-onion', qty: 20, unitCost: 15, reason: 'prep_error', date: daysAgo(3), recordedBy: 'يوسف المطبخ', status: 'approved' },
  { id: 'w-15', branchId: 'br-tanta', materialId: 'm-mozzarella', qty: 3, unitCost: 240, reason: 'prep_error', date: daysAgo(4), recordedBy: 'يوسف المطبخ', status: 'approved' },
  { id: 'w-16', branchId: 'br-tanta', materialId: 'm-milk', qty: 8, unitCost: 30, reason: 'prep_error', date: daysAgo(5), recordedBy: 'يوسف المطبخ', status: 'approved' },
  { id: 'w-17', branchId: 'br-mahalla', materialId: 'm-chicken', qty: 6, unitCost: 180, reason: 'expired', date: daysAgo(3), recordedBy: 'أمين مخزن المحلة', status: 'approved' },
  { id: 'w-18', branchId: 'br-mahalla', materialId: 'm-tomato', qty: 25, unitCost: 18, reason: 'damaged', date: daysAgo(6), recordedBy: 'أمين مخزن المحلة', status: 'approved' },
  { id: 'w-19', branchId: 'br-mahalla', materialId: 'm-milk', qty: 12, unitCost: 30, reason: 'expired', date: daysAgo(9), recordedBy: 'أمين مخزن المحلة', status: 'approved' },
];

/** Base daily quantities per branch — the same numbers the backend seed uses. */
const DAILY_SALES_QTY = {
  'br-tanta': {
    'd-chicken-burger': 38, 'd-beef-burger': 18, 'd-shawarma': 24,
    'd-alfredo': 12, 'd-caesar': 9, 'd-fries': 28,
  },
  'br-mahalla': {
    'd-chicken-burger': 22, 'd-beef-burger': 10, 'd-shawarma': 14,
    'd-alfredo': 7, 'd-caesar': 5, 'd-fries': 16,
  },
};

/** Dish cost from the active mock recipe × the materials' unit costs. */
function mockDishCost(menuItemId) {
  const recipe = MOCK_RECIPES.find((r) => r.menuItemId === menuItemId && r.isActive);
  if (!recipe) return null;
  const cost = recipe.items.reduce((sum, it) => {
    const material = MOCK_MATERIALS.find((m) => m.id === it.materialId);
    return sum + it.qty * (material?.unitCost ?? 0);
  }, 0);
  return Math.round(cost * 100) / 100;
}

/**
 * 5 days × 6 dishes × 2 branches = 60 sales, generated exactly like the
 * backend seeder (base qty + day % 3, price and cost snapshotted per sale).
 * Total revenue is 108,805 EGP, same as the backend seed.
 */
function buildMockSales() {
  const sales = [];
  for (let day = 5; day >= 1; day--) {
    const soldDate = new Date();
    soldDate.setDate(soldDate.getDate() - day);
    const soldOn = soldDate.toISOString().slice(0, 10);
    for (const [branchId, daily] of Object.entries(DAILY_SALES_QTY)) {
      for (const [menuItemId, baseQty] of Object.entries(daily)) {
        const qty = baseQty + (day % 3);
        const menuItem = MOCK_MENU_ITEMS.find((m) => m.id === menuItemId);
        const unitCost = mockDishCost(menuItemId);
        sales.push({
          id: `s-${branchId}-${menuItemId}-${day}`,
          branchId,
          menuItemId,
          recipeVersion: 1,
          qty,
          unitPrice: menuItem.price,
          unitCost,
          totalPrice: qty * menuItem.price,
          totalCost: Math.round(qty * unitCost * 100) / 100,
          soldOn,
          recordedBy: 'مدير الفرع',
        });
      }
    }
  }
  return sales;
}

export const MOCK_SALES = buildMockSales();

export const MOCK_NOTIFICATIONS = [
  { id: 'n-1', type: 'expiry', title: 'دفعة دجاج صدور هتنتهي خلال يومين', body: 'فرع طنطا — 12 كجم بسعر 180 ج/كجم.', link: '/dashboard/manager', branchId: 'br-tanta', createdAt: daysAgo(0, 2) },
  { id: 'n-2', type: 'waste_review', title: 'هدر جسيم محتاج مراجعة', body: '5 كجم لحم بقري تالف بقيمة 1,600 ج — مستني اعتمادك أو رفضك.', link: '/dashboard/manager', branchId: 'br-tanta', createdAt: daysAgo(0, 5) },
  { id: 'n-3', type: 'count', title: 'جرد SC-88 مستني اعتمادك', body: 'فرع طنطا — 5 أصناف، الفرق الكلي ‎-3.2 كجم.', link: '/dashboard/manager', branchId: 'br-tanta', createdAt: daysAgo(0, 6) },
  { id: 'n-4', type: 'low_stock', title: 'اللبن تحت الحد الأدنى', body: 'فرع طنطا — المتاح 8 لتر والحد الأدنى 10 لتر.', link: '/dashboard/keeper', branchId: 'br-tanta', createdAt: daysAgo(0, 8) },
  { id: 'n-5', type: 'receipt', title: 'طلب الشراء PO-1041 متوقع وصوله بكرة', body: 'شركة النيل للتوريدات — دجاج ولحم بقري.', link: '/dashboard/keeper', branchId: 'br-tanta', createdAt: daysAgo(1, 1) },
  { id: 'n-6', type: 'expiry', title: 'دفعة لبن هتنتهي خلال ٣ أيام', body: 'فرع طنطا — 8 لتر بسعر 30 ج/لتر.', link: '/dashboard/keeper', branchId: 'br-tanta', createdAt: daysAgo(1, 4) },
];

// Sample insights (rule-based for now; the real AI engine lands in Phase 4).
export const MOCK_INSIGHTS = [
  { id: 'ai-1', severity: 'high', title: 'الدجاج أعلى خامة في الهدر الشهر ده', body: 'تكلفته 5,700 ج (46% من الهدر). أغلبه انتهاء صلاحية — راجع كمية طلب الشراء الأسبوعي قبل ما تطلب تاني.' },
  { id: 'ai-2', severity: 'medium', title: 'فرع المحلة هدره أقل من طنطا بـ 31%', body: 'رغم مبيعات متقاربة. قارن وصفات التشغيل بين الفرعين — غالباً فرق في كميات التحضير.' },
  { id: 'ai-3', severity: 'info', title: 'الطماطم بتتلف قبل انتهاء صلاحيتها', body: 'خزّنها بعيد عن البصل، ودرجة حرارة التخزين المثالية ليها أقل من اللي في المخزن دلوقتي.' },
];

// Admin settings (Phase 5): the four known keys with their code defaults.
// `source` is 'default' until the admin stores a value.
export const MOCK_SETTINGS = [
  { key: 'waste_auto_approve_limit', value: 500, type: 'float', label: 'حد الاعتماد التلقائي للهدر (جنيه)', source: 'default' },
  { key: 'variance_tolerance', value: 0.03, type: 'float', label: 'نسبة التسامح في الجرد (كسر، 0.03 = 3%)', source: 'default' },
  { key: 'session_lifetime_minutes', value: 480, type: 'int', label: 'مدة الجلسة (دقيقة)', source: 'default' },
  { key: 'low_stock_threshold', value: 5, type: 'float', label: 'حد المخزون المنخفض الافتراضي (كمية، عند غياب حد الصنف)', source: 'default' },
];

// Audit log (Phase 5): plausible rows synthesized from the demo activity —
// logins, waste approvals, count approvals, purchase orders, admin changes.
export const MOCK_AUDIT_LOG = [
  { id: 12, userId: 'u-1', userName: 'أحمد المالك', userEmail: 'owner@waffer.test', userBranchId: null, action: 'admin.settings.updated', subjectType: null, subjectId: null, metadata: { keys: ['waste_auto_approve_limit'] }, ipAddress: '127.0.0.1', userAgent: null, createdAt: daysAgo(0, 1) },
  { id: 11, userId: 'u-3', userName: 'خالد مدير الفرع', userEmail: 'manager@waffer.test', userBranchId: 'br-tanta', action: 'waste.approved', subjectType: 'waste_record', subjectId: 'w-07', metadata: null, ipAddress: '127.0.0.1', userAgent: null, createdAt: daysAgo(0, 3) },
  { id: 10, userId: 'u-4', userName: 'سارة أمين المخزن', userEmail: 'keeper@waffer.test', userBranchId: 'br-tanta', action: 'inventory.receipt.created', subjectType: 'receipt', subjectId: 'r-1', metadata: null, ipAddress: '127.0.0.1', userAgent: null, createdAt: daysAgo(0, 5) },
  { id: 9, userId: 'u-3', userName: 'خالد مدير الفرع', userEmail: 'manager@waffer.test', userBranchId: 'br-tanta', action: 'count.approved', subjectType: 'stock_count', subjectId: 'SC-87', metadata: null, ipAddress: '127.0.0.1', userAgent: null, createdAt: daysAgo(0, 8) },
  { id: 8, userId: 'u-4', userName: 'سارة أمين المخزن', userEmail: 'keeper@waffer.test', userBranchId: 'br-tanta', action: 'count.submitted', subjectType: 'stock_count', subjectId: 'SC-88', metadata: null, ipAddress: '127.0.0.1', userAgent: null, createdAt: daysAgo(1, 2) },
  { id: 7, userId: 'u-3', userName: 'خالد مدير الفرع', userEmail: 'manager@waffer.test', userBranchId: 'br-tanta', action: 'inventory.purchase_order.sent', subjectType: 'purchase_order', subjectId: 'PO-1041', metadata: null, ipAddress: '127.0.0.1', userAgent: null, createdAt: daysAgo(1, 4) },
  { id: 6, userId: 'u-5', userName: 'يوسف المطبخ', userEmail: 'kitchen@waffer.test', userBranchId: 'br-tanta', action: 'waste.logged', subjectType: 'waste_record', subjectId: 'w-19', metadata: null, ipAddress: '127.0.0.1', userAgent: null, createdAt: daysAgo(1, 6) },
  { id: 5, userId: 'u-2', userName: 'منى مدير النظام', userEmail: 'admin@waffer.test', userBranchId: null, action: 'admin.user.created', subjectType: 'user', subjectId: 'u-5', metadata: { role: 'kitchen_staff' }, ipAddress: '127.0.0.1', userAgent: null, createdAt: daysAgo(2, 1) },
  { id: 4, userId: 'u-1', userName: 'أحمد المالك', userEmail: 'owner@waffer.test', userBranchId: null, action: 'auth.login', subjectType: null, subjectId: null, metadata: null, ipAddress: '127.0.0.1', userAgent: null, createdAt: daysAgo(2, 3) },
  { id: 3, userId: 'u-4', userName: 'سارة أمين المخزن', userEmail: 'keeper@waffer.test', userBranchId: 'br-tanta', action: 'waste.logged', subjectType: 'waste_record', subjectId: 'w-18', metadata: null, ipAddress: '127.0.0.1', userAgent: null, createdAt: daysAgo(2, 5) },
  { id: 2, userId: 'u-3', userName: 'خالد مدير الفرع', userEmail: 'manager@waffer.test', userBranchId: 'br-tanta', action: 'auth.login', subjectType: null, subjectId: null, metadata: null, ipAddress: '127.0.0.1', userAgent: null, createdAt: daysAgo(3, 1) },
  { id: 1, userId: 'u-1', userName: 'أحمد المالك', userEmail: 'owner@waffer.test', userBranchId: null, action: 'admin.branch.created', subjectType: 'branch', subjectId: 'br-mahalla', metadata: null, ipAddress: '127.0.0.1', userAgent: null, createdAt: daysAgo(4, 2) },
];
