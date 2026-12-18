export interface TopItemCandidate {
  variantId: string;
  name: string;
  sku: string;
  imageUrl: string | null;
  quantity: number;
}

export interface TopItem {
  variantId: string;
  name: string;
  sku: string;
  imageUrl: string | null;
  totalQuantity: number;
}

// Ranks variants by the total quantity across all rows; ties are ordered by name.
export function topItemsByQuantity(items: TopItemCandidate[], limit = 5): TopItem[] {
  const totals = new Map<string, TopItem>();
  for (const item of items) {
    if (item.quantity <= 0) continue;
    const current = totals.get(item.variantId);
    if (current) {
      current.totalQuantity += item.quantity;
    } else {
      totals.set(item.variantId, {
        variantId: item.variantId,
        name: item.name,
        sku: item.sku,
        imageUrl: item.imageUrl,
        totalQuantity: item.quantity,
      });
    }
  }
  return Array.from(totals.values())
    .sort((a, b) => b.totalQuantity - a.totalQuantity || a.name.localeCompare(b.name))
    .slice(0, limit);
}
