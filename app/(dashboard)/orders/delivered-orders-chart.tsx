import type { CurrencyAmounts, DeliveredOrdersMonth } from '@/lib/delivered-orders-summary';

type Props = {
  months: DeliveredOrdersMonth[];
};

function formatAmounts(amounts: CurrencyAmounts) {
  const entries = Object.entries(amounts);
  if (entries.length === 0) return '—';
  return entries
    .map(([currency, amount]) => new Intl.NumberFormat('es-CL', { style: 'currency', currency }).format(amount))
    .join(' · ');
}

export function DeliveredOrdersChart({ months }: Props) {
  const maxCount = Math.max(1, ...months.map((month) => month.count));

  return (
    <div className="rounded-lg border p-4 space-y-3">
      <div>
        <h2 className="font-semibold">Delivered orders by month</h2>
        <p className="text-sm text-muted-foreground">Last {months.length} months with delivered orders, grouped by order creation date.</p>
      </div>
      {months.length === 0 ? (
        <p className="text-sm text-muted-foreground">No delivered orders.</p>
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-[6rem_1fr_3rem] gap-2 text-xs font-medium text-muted-foreground sm:grid-cols-[6rem_1fr_3rem_minmax(8rem,1fr)_minmax(8rem,1fr)]">
            <span>Month</span>
            <span>Orders</span>
            <span className="text-right">#</span>
            <span className="hidden sm:block">Total price</span>
            <span className="hidden sm:block">Estimated gain</span>
          </div>
          {months.map((month) => (
            <div key={month.month} className="grid grid-cols-[6rem_1fr_3rem] items-center gap-2 text-sm sm:grid-cols-[6rem_1fr_3rem_minmax(8rem,1fr)_minmax(8rem,1fr)]">
              <span>{month.month}</span>
              <div className="h-3 rounded bg-muted">
                <div className="h-3 rounded bg-green-500" style={{ width: `${(month.count / maxCount) * 100}%` }} />
              </div>
              <span className="text-right">{month.count}</span>
              <span className="hidden sm:block">{formatAmounts(month.total)}</span>
              <span className="hidden sm:block">
                {formatAmounts(month.gain)}
                {month.gainUnavailable > 0 && <span className="ml-1 text-muted-foreground">({month.gainUnavailable} unavailable)</span>}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
