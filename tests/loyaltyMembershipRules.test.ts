import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMembershipEndsAt,
  computeTierThresholds,
  decideMembershipAction,
  nearestRankPercentile,
  resolveQualifyingTier,
} from '../lib/loyalty-membership-rules';

test('nearestRankPercentile picks the value at the nearest rank', () => {
  const values = [10, 20, 30, 40];
  assert.equal(nearestRankPercentile(values, 50), 20);
  assert.equal(nearestRankPercentile(values, 75), 30);
  assert.equal(nearestRankPercentile(values, 0), 10);
  assert.equal(nearestRankPercentile([], 90), 0);
});

test('computeTierThresholds ignores non-positive points and applies the tier minimum', () => {
  const thresholds = computeTierThresholds(
    [
      { id: 'gold', percentileThreshold: 50, minimumPoints: 100 },
      { id: 'basic', percentileThreshold: null, minimumPoints: 0 },
    ],
    [0, -5, 10, 20, 300, 400]
  );
  assert.equal(thresholds[0].percentilePoints, 20);
  assert.equal(thresholds[0].requiredPoints, 100);
  assert.equal(thresholds[1].percentilePoints, 0);
  assert.equal(thresholds[1].requiredPoints, 0);
});

test('resolveQualifyingTier returns the highest tier met, falling back to the default tier', () => {
  const candidates = [
    { tierId: 'basic', thresholdId: 'a', rank: 1, requiredPoints: 0, validityDays: null, isDefault: true },
    { tierId: 'silver', thresholdId: 'b', rank: 2, requiredPoints: 100, validityDays: 365, isDefault: false },
    { tierId: 'gold', thresholdId: 'c', rank: 3, requiredPoints: 500, validityDays: 365, isDefault: false },
  ];
  assert.equal(resolveQualifyingTier(candidates, 600)?.tierId, 'gold');
  assert.equal(resolveQualifyingTier(candidates, 150)?.tierId, 'silver');
  const withoutSilver = candidates.filter((candidate) => candidate.tierId !== 'silver');
  assert.equal(resolveQualifyingTier(withoutSilver, 150)?.tierId, 'basic');
});

test('decideMembershipAction promotes immediately but renews or downgrades only after expiry', () => {
  const now = new Date('2025-06-01T00:00:00Z');
  const future = new Date('2025-12-01T00:00:00Z');
  const past = new Date('2025-05-01T00:00:00Z');

  assert.equal(decideMembershipAction(null, { rank: 1 }, now), 'assign');
  assert.equal(decideMembershipAction({ tierRank: 1, endsAt: future }, { rank: 2 }, now), 'promote');
  assert.equal(decideMembershipAction({ tierRank: 2, endsAt: future }, { rank: 1 }, now), 'none');
  assert.equal(decideMembershipAction({ tierRank: 2, endsAt: past }, { rank: 2 }, now), 'renew');
  assert.equal(decideMembershipAction({ tierRank: 2, endsAt: past }, { rank: 1 }, now), 'downgrade');
  assert.equal(decideMembershipAction({ tierRank: 2, endsAt: null }, { rank: 1 }, now), 'none');
});

test('computeMembershipEndsAt returns null for non-expiring tiers', () => {
  const startsAt = new Date('2025-01-01T00:00:00Z');
  assert.equal(computeMembershipEndsAt(startsAt, null), null);
  assert.equal(computeMembershipEndsAt(startsAt, 10)?.toISOString(), '2025-01-11T00:00:00.000Z');
});
