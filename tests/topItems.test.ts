import { describe, expect, it } from 'vitest';
import { topItemsByQuantity } from '../lib/top-items';

const item = (variantId: string, quantity: number, name = variantId) => ({
  variantId,
  name,
  sku: `${variantId}-sku`,
  imageUrl: null,
  quantity,
});

describe('topItemsByQuantity', () => {
  it('sums quantities per variant across rows and keeps the top five', () => {
    const top = topItemsByQuantity([
      item('a', 1), item('b', 2), item('a', 4), item('c', 3), item('d', 2), item('b', 1),
      item('e', 1), item('f', 1),
    ]);
    expect(top.map((entry) => [entry.variantId, entry.totalQuantity])).toEqual([
      ['a', 5],
      ['b', 3],
      ['c', 3],
      ['d', 2],
      ['e', 1],
    ]);
  });

  it('ignores non-positive quantities', () => {
    const top = topItemsByQuantity([item('a', 0), item('b', -2), item('c', 1)]);
    expect(top.map((entry) => entry.variantId)).toEqual(['c']);
  });
});
