import test from 'node:test';
import assert from 'node:assert/strict';
import { summarizeDeliveredOrdersByMonth } from '../lib/delivered-orders-summary';

test('summarizes delivered orders per month, skipping other statuses and counting unknown gains', () => {
  const months = summarizeDeliveredOrdersByMonth([
    { status: 'delivered', currency: 'CLP', total: 10000, profit: 3000, createdAt: new Date('2025-01-10T12:00:00Z') },
    { status: 'delivered', currency: 'CLP', total: 5000, profit: null, createdAt: new Date('2025-01-20T12:00:00Z') },
    { status: 'shipped', currency: 'CLP', total: 7000, profit: 1000, createdAt: new Date('2025-01-21T12:00:00Z') },
    { status: 'delivered', currency: 'CLP', total: 4000, profit: 1500, createdAt: new Date('2025-02-01T12:00:00Z') },
  ]);

  assert.deepEqual(months, [
    { month: '2025-01', count: 2, total: { CLP: 15000 }, gain: { CLP: 3000 }, gainUnavailable: 1 },
    { month: '2025-02', count: 1, total: { CLP: 4000 }, gain: { CLP: 1500 }, gainUnavailable: 0 },
  ]);
});
