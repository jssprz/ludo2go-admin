import { expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { getCartListStatus, summarizeCartSubtotal } from '../lib/cart-list';

test('cart list status is active when the cart or any item was updated inside the inactivity window', () => {
  const cutoff = new Date('2026-10-10T11:00:00Z');
  const old = new Date('2026-09-01T00:00:00Z');
  const recent = new Date('2026-10-20T00:00:00Z');
  expect(getCartListStatus({ updatedAt: recent, items: [{ updatedAt: old }] }, cutoff)).toBe('active');
  expect(getCartListStatus({ updatedAt: old, items: [{ updatedAt: old }, { updatedAt: recent }] }, cutoff)).toBe('active');
  expect(getCartListStatus({ updatedAt: old, items: [{ updatedAt: old }] }, cutoff)).toBe('abandoned');
});

test('cart subtotal sums priced items and counts the ones without a recorded price', () => {
  expect(summarizeCartSubtotal([
    { quantity: 2, unitPrice: 15000 },
    { quantity: 1, unitPrice: null },
    { quantity: 3, unitPrice: 1000 },
  ])).toEqual({ amount: 33000, unpricedItems: 1 });
});
