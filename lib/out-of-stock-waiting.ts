import { prisma } from '@jssprz/ludo2go-database';

export const OUT_OF_STOCK_VARIANT_PREFIX = 'out-of-stock-variant|';

export type OutOfStockWaitingStats = {
  registrations: number;
  /** Registrants with no non-cancelled order of the variant placed after they registered. */
  waiting: number;
};

/**
 * Summarizes out-of-stock-variant registrations per variant SKU.
 * A registration is "waiting" while its email has not ordered that variant since registering.
 */
export async function getOutOfStockWaitingBySku(): Promise<Map<string, OutOfStockWaitingStats>> {
  const registrations = await prisma.earlyAccessEmail.findMany({
    where: { source: { startsWith: OUT_OF_STOCK_VARIANT_PREFIX } },
    select: { email: true, source: true, createdAt: true },
  });

  const stats = new Map<string, OutOfStockWaitingStats>();
  if (registrations.length === 0) return stats;

  const skuOf = (source: string | null) => (source ?? '').slice(OUT_OF_STOCK_VARIANT_PREFIX.length);
  const skus = Array.from(new Set(registrations.map((r) => skuOf(r.source))));
  const variants = await prisma.productVariant.findMany({
    where: { sku: { in: skus } },
    select: { id: true, sku: true },
  });
  const variantIdBySku = new Map(variants.map((v) => [v.sku, v.id]));

  const earliest = registrations.reduce(
    (min, r) => (r.createdAt < min ? r.createdAt : min),
    registrations[0].createdAt
  );
  const orderItems = await prisma.orderItem.findMany({
    where: {
      variantId: { in: Array.from(variantIdBySku.values()) },
      order: { status: { not: 'cancelled' }, createdAt: { gte: earliest } },
    },
    select: {
      variantId: true,
      order: { select: { createdAt: true, customer: { select: { email: true } } } },
    },
  });

  // Latest order time per variant and customer email (emails compared case-insensitively)
  const lastOrderAt = new Map<string, number>();
  for (const item of orderItems) {
    const key = `${item.variantId}|${item.order.customer.email.toLowerCase()}`;
    lastOrderAt.set(key, Math.max(lastOrderAt.get(key) ?? 0, item.order.createdAt.getTime()));
  }

  for (const registration of registrations) {
    const sku = skuOf(registration.source);
    const variantId = variantIdBySku.get(sku);
    const row = stats.get(sku) ?? { registrations: 0, waiting: 0 };
    row.registrations++;
    const lastOrder = variantId
      ? lastOrderAt.get(`${variantId}|${registration.email.toLowerCase()}`)
      : undefined;
    if (lastOrder === undefined || lastOrder <= registration.createdAt.getTime()) {
      row.waiting++;
    }
    stats.set(sku, row);
  }

  return stats;
}
