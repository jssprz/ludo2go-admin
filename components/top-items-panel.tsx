import type { TopItem } from '@/lib/top-items';

type Props = {
  items: TopItem[];
};

export function TopItemsPanel({ items }: Props) {
  if (items.length === 0) return null;

  return (
    <div className="rounded-lg border p-4">
      <h2 className="font-semibold">Top items by quantity</h2>
      <ol className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        {items.map((item, index) => (
          <li key={item.variantId} className="flex items-center gap-3 text-sm">
            <span className="w-4 text-muted-foreground">{index + 1}.</span>
            {item.imageUrl && (
              <img src={item.imageUrl} alt={item.name || item.sku} className="h-9 w-9 rounded object-cover border" />
            )}
            <div className="flex min-w-0 flex-col">
              <span className="truncate font-medium">{item.name || item.sku}</span>
              <span className="text-xs text-muted-foreground">{item.totalQuantity} units</span>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
