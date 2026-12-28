import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isMembershipActive,
  parsePositiveInteger,
  resolvePointsRule,
  validateRedemption,
} from '../lib/loyalty-rules';

test('resolvePointsRule prefers the active tier rule over the global rule', () => {
  const rules = [
    { reason: 'order_purchase', points: 1, membershipTierId: null, isActive: true },
    { reason: 'order_purchase', points: 3, membershipTierId: 'gold', isActive: true },
    { reason: 'review_created', points: 9, membershipTierId: null, isActive: true },
  ];

  assert.equal(resolvePointsRule(rules, 'order_purchase', 'gold')?.points, 3);
  assert.equal(resolvePointsRule(rules, 'order_purchase', 'silver')?.points, 1);
  assert.equal(resolvePointsRule(rules, 'order_purchase', null)?.points, 1);
  assert.equal(resolvePointsRule(rules, 'referral', null), null);
});

test('resolvePointsRule skips inactive tier rules', () => {
  const rules = [
    { reason: 'referral', points: 1, membershipTierId: null, isActive: true },
    { reason: 'referral', points: 5, membershipTierId: 'gold', isActive: false },
  ];

  assert.equal(resolvePointsRule(rules, 'referral', 'gold')?.points, 1);
});

test('isMembershipActive respects the active flag and date window', () => {
  const now = new Date('2026-06-01T00:00:00Z');
  const base = { startsAt: new Date('2026-01-01T00:00:00Z'), endsAt: null, active: true };

  assert.equal(isMembershipActive(base, now), true);
  assert.equal(isMembershipActive({ ...base, active: false }, now), false);
  assert.equal(isMembershipActive({ ...base, startsAt: new Date('2026-07-01T00:00:00Z') }, now), false);
  assert.equal(isMembershipActive({ ...base, endsAt: new Date('2026-05-31T00:00:00Z') }, now), false);
  assert.equal(isMembershipActive({ ...base, endsAt: new Date('2026-06-02T00:00:00Z') }, now), true);
});

test('validateRedemption rejects non-positive and overdrawn amounts', () => {
  assert.equal(validateRedemption(100, 100), null);
  assert.match(validateRedemption(100, 101) ?? '', /insufficient points/);
  assert.match(validateRedemption(100, 0) ?? '', /positive integer/);
  assert.match(validateRedemption(100, 1.5) ?? '', /positive integer/);
});

test('parsePositiveInteger accepts numeric strings and rejects invalid values', () => {
  assert.equal(parsePositiveInteger('12'), 12);
  assert.equal(parsePositiveInteger(12), 12);
  assert.equal(parsePositiveInteger('1.5'), null);
  assert.equal(parsePositiveInteger(''), null);
  assert.equal(parsePositiveInteger(0), null);
});
