import { prisma } from '@jssprz/ludo2go-database';

export const OUT_OF_STOCK_VARIANT_PREFIX = 'out-of-stock-variant|';

export type OutOfStockWaitingStats = {
  registrations: number;
  /** Registrants with no non-cancelled order of the variant placed after they registered. */
  waiting: number;
};

export type OutOfStockRegistration = {
  sku: string;
  email: string;
  /** True while the registrant has not ordered the variant since registering. */
  waiting: boolean;
};

/**
 * Lists out-of-stock-variant registrations, optionally limited to some SKUs.
 * A registration is "waiting" while its email has not ordered that variant since registering.
 */
export async function getOutOfStockRegistrations(skus?: string[]): Promise<OutOfStockRegistration[]> {
  const registrations = await prisma.earlyAccessEmail.findMany({
    where: { source: { startsWith: OUT_OF_STOCK_VARIANT_PREFIX } },
    select: { email: true, source: true, createdAt: true },
  });

  const skuOf = (source: string | null) => (source ?? '').slice(OUT_OF_STOCK_VARIANT_PREFIX.length);
  const selected = skus
    ? registrations.filter((r) => skus.includes(skuOf(r.source)))
    : registrations;
  if (selected.length === 0) return [];

  const registeredSkus = Array.from(new Set(selected.map((r) => skuOf(r.source))));
  const variants = await prisma.productVariant.findMany({
    where: { sku: { in: registeredSkus } },
    select: { id: true, sku: true },
  });
  const variantIdBySku = new Map(variants.map((v) => [v.sku, v.id]));

  const earliest = selected.reduce(
    (min, r) => (r.createdAt < min ? r.createdAt : min),
    selected[0].createdAt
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

  return selected.map((registration) => {
    const sku = skuOf(registration.source);
    const variantId = variantIdBySku.get(sku);
    const lastOrder = variantId
      ? lastOrderAt.get(`${variantId}|${registration.email.toLowerCase()}`)
      : undefined;
    const waiting = lastOrder === undefined || lastOrder <= registration.createdAt.getTime();
    return { sku, email: registration.email, waiting };
  });
}

/**
 * Summarizes out-of-stock-variant registrations per variant SKU.
 */
export async function getOutOfStockWaitingBySku(): Promise<Map<string, OutOfStockWaitingStats>> {
  const stats = new Map<string, OutOfStockWaitingStats>();
  for (const registration of await getOutOfStockRegistrations()) {
    const row = stats.get(registration.sku) ?? { registrations: 0, waiting: 0 };
    row.registrations++;
    if (registration.waiting) row.waiting++;
    stats.set(registration.sku, row);
  }
  return stats;
}
