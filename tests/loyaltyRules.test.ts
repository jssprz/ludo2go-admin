import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateRulePoints,
  isMembershipActive,
  orderPointsBaseAmount,
  parsePositiveInteger,
  resolvePointsRule,
  validateRedemption,
  validateRuleCalculation,
} from '../lib/loyalty-rules';

test('orderPointsBaseAmount excludes the promo discount and never goes negative', () => {
  assert.equal(orderPointsBaseAmount({ subtotal: 10000, promoDiscount: 2500 }), 7500);
  assert.equal(orderPointsBaseAmount({ subtotal: 1000, promoDiscount: 3000 }), 0);
});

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

test('calculateRulePoints scales per-amount rules by completed steps', () => {
  const rule = { reason: 'order_purchase', points: 2, calculation: 'per_amount' as const, amountStep: 1000, membershipTierId: null, isActive: true };
  assert.equal(calculateRulePoints(rule, 2999), 4);
  assert.equal(calculateRulePoints(rule, undefined), null);
  assert.equal(calculateRulePoints({ ...rule, calculation: 'fixed', amountStep: null }, undefined), 2);
});

test('validateRuleCalculation requires a positive step for per-amount rules', () => {
  assert.notEqual(validateRuleCalculation('per_amount', null), null);
  assert.notEqual(validateRuleCalculation('per_amount', 0), null);
  assert.equal(validateRuleCalculation('per_amount', 500), null);
  assert.equal(validateRuleCalculation('fixed', null), null);
});
