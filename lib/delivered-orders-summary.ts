export type DeliveredOrderInput = {
  status: string;
  currency: string;
  total: number;
  profit: number | null;
  createdAt: Date;
};

export type CurrencyAmounts = Record<string, number>;

export type DeliveredOrdersMonth = {
  month: string;
  count: number;
  total: CurrencyAmounts;
  gain: CurrencyAmounts;
  gainUnavailable: number;
};

const MAX_MONTHS = 12;

// Buckets by creation month (UTC), since orders have no delivered timestamp.
export function summarizeDeliveredOrdersByMonth(orders: DeliveredOrderInput[]): DeliveredOrdersMonth[] {
  const byMonth = new Map<string, DeliveredOrdersMonth>();

  for (const order of orders) {
    if (order.status !== 'delivered') continue;

    const month = order.createdAt.toISOString().slice(0, 7);
    const bucket = byMonth.get(month) ?? { month, count: 0, total: {}, gain: {}, gainUnavailable: 0 };
    bucket.count += 1;
    bucket.total[order.currency] = (bucket.total[order.currency] ?? 0) + order.total;

    if (order.profit === null) {
      bucket.gainUnavailable += 1;
    } else {
      bucket.gain[order.currency] = (bucket.gain[order.currency] ?? 0) + order.profit;
    }

    byMonth.set(month, bucket);
  }

  return Array.from(byMonth.values())
    .sort((a, b) => a.month.localeCompare(b.month))
    .slice(-MAX_MONTHS);
}
