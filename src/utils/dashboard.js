/**
 * Pure dashboard rules (no data access, no JSX).
 * Dates are compared at day granularity.
 */
export const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function daysUntil(isoDate) {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const target = new Date(isoDate);
  target.setHours(0, 0, 0, 0);
  return Math.round((target - now) / MS_PER_DAY);
}

/** Batch status from its expiry date: expired / expiring soon / ok. */
export function batchStatus(batch, soonDays = 14) {
  const left = daysUntil(batch.expiryDate);
  if (left < 0) return 'expired';
  if (left <= 3) return 'critical';
  if (left <= soonDays) return 'soon';
  return 'ok';
}

export const BATCH_STATUS_META = Object.freeze({
  expired: { label: 'منتهي', tone: 'error' },
  critical: { label: 'قرب ينتهي', tone: 'error' },
  soon: { label: 'قرب ينتهي', tone: 'warning' },
  ok: { label: 'متاح', tone: 'ok' },
});

/** Total on-hand quantity of a material across its batches. */
export function materialStock(materialId, batches) {
  return batches.filter((b) => b.materialId === materialId).reduce((sum, b) => sum + b.qtyRemaining, 0);
}

export function isBelowPar(material, batches) {
  return materialStock(material.id, batches) < material.parLevel;
}

/** Inventory value = Σ qtyRemaining × unitCost over batches. */
export function inventoryValue(batches) {
  return batches.reduce((sum, b) => sum + b.qtyRemaining * b.unitCost, 0);
}

/** Waste cost grouped by reason: [{ reason, label, cost, pct }].
 * `reasons` is keyed by constant name (EXPIRED, DAMAGED, …) with an `id`
 * field — lookup is by id, not by key. */
export function wasteByReason(records, reasons) {
  const total = records.reduce((sum, r) => sum + r.qty * r.unitCost, 0);
  const byReason = new Map();
  records.forEach((r) => {
    byReason.set(r.reason, (byReason.get(r.reason) ?? 0) + r.qty * r.unitCost);
  });
  const metaById = new Map(Object.values(reasons).map((r) => [r.id, r]));
  return [...byReason.entries()]
    .map(([reason, cost]) => ({
      reason,
      label: metaById.get(reason)?.label ?? reason,
      cost,
      pct: total > 0 ? Math.round((cost / total) * 100) : 0,
    }))
    .sort((a, b) => b.cost - a.cost);
}

export function wasteTotal(records) {
  return records.reduce((sum, r) => sum + r.qty * r.unitCost, 0);
}

/** Gross waste up to this value auto-approves; above it needs manager review. */
export const WASTE_AUTO_APPROVE_LIMIT = 500;

/** Status labels + pill tones for waste records (mirror the backend enums). */
export const WASTE_STATUS_META = Object.freeze({
  pending: { label: 'مستني مراجعة', tone: 'warning' },
  approved: { label: 'معتمد', tone: 'ok' },
  rejected: { label: 'مرفوض', tone: 'error' },
});

/** Status labels + pill tones for stock counts (mirror the backend enums). */
export const COUNT_STATUS_META = Object.freeze({
  draft: { label: 'مسودة', tone: 'warning' },
  pending_approval: { label: 'مستني اعتماد', tone: 'warning' },
  approved: { label: 'معتمد', tone: 'ok' },
});

/** Status labels + pill tones for purchase orders (mirror the backend enum). */
export const PO_STATUS_META = Object.freeze({
  draft: { label: 'مسودة', tone: 'warning' },
  sent: { label: 'مُرسل', tone: 'ok' },
  partially_received: { label: 'استلام جزئي', tone: 'warning' },
  received: { label: 'مستلم بالكامل', tone: 'ok' },
  cancelled: { label: 'ملغي', tone: 'error' },
});

/**
 * Variance of one count item — same math as the backend
 * (`VarianceSnapshot::calculate`): difference = counted − theoretical;
 * flagged when |difference/theoretical| > 3% (exactly 3% does not flag).
 */
export const VARIANCE_TOLERANCE = 0.03;

export function varianceFor(theoretical, counted) {
  const difference = Math.round((counted - theoretical) * 1000) / 1000;
  if (theoretical > 0) {
    const ratio = difference / theoretical;
    return {
      difference,
      differencePct: Math.round(ratio * 100 * 100) / 100,
      exceedsTolerance: Math.abs(ratio) > VARIANCE_TOLERANCE,
    };
  }
  return { difference, differencePct: null, exceedsTolerance: difference !== 0 };
}

/** "صباح الخير" before noon, "مساء الخير" after. */
export function dayGreeting() {
  return new Date().getHours() < 12 ? 'صباح الخير' : 'مساء الخير';
}

/** "X ج" with Arabic thousands separators. */
export function formatEGP(value) {
  return `${Math.round(value).toLocaleString('ar-EG')} ج`;
}

/**
 * Recipe quantities are stored in the ingredient's base unit (كجم / لتر),
 * but a cook reads grams and millilitres — convert for display only.
 * Pieces and already-small units pass through unchanged.
 */
export function formatRecipeQty(qty, unit) {
  const small = { 'كجم': 'جم', 'لتر': 'مل' }[unit];
  if (!small) return `${Number(qty).toLocaleString('ar-EG')} ${unit}`;
  const converted = Math.round(Number(qty) * 1000 * 100) / 100;
  return `${converted.toLocaleString('ar-EG')} ${small}`;
}


/** "اليوم" / "أمس" / "منذ N يوم" / "منذ N ساعة" for notification timestamps. */
export function timeAgo(isoDate) {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const hours = Math.floor(diffMs / (60 * 60 * 1000));
  if (hours < 1) return 'الآن';
  if (hours < 24) return `منذ ${hours} ${hours === 1 ? 'ساعة' : hours === 2 ? 'ساعتين' : 'ساعات'}`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'أمس';
  if (days === 2) return 'منذ يومين';
  return `منذ ${days} أيام`;
}
