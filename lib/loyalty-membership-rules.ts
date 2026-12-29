export const QUALIFYING_WINDOW_DAYS = 365;

const DAY_MS = 24 * 60 * 60 * 1000;

export function qualifyingWindowStart(now: Date): Date {
  return new Date(now.getTime() - QUALIFYING_WINDOW_DAYS * DAY_MS);
}

// Nearest-rank percentile over values sorted in ascending order; 0 when there are no values.
export function nearestRankPercentile(valuesAscending: readonly number[], percentile: number): number {
  if (valuesAscending.length === 0) return 0;
  const rank = Math.ceil((percentile / 100) * valuesAscending.length);
  const index = Math.min(Math.max(rank, 1), valuesAscending.length) - 1;
  return valuesAscending[index];
}

export type TierThresholdSource = {
  id: string;
  percentileThreshold: number | null;
  minimumPoints: number;
};

export type ComputedTierThreshold = {
  tierId: string;
  percentileThreshold: number;
  percentilePoints: number;
  minimumPoints: number;
  requiredPoints: number;
};

// Only customers with positive qualifying points take part in the percentile.
// requiredPoints is the percentile points, never below the tier's minimum.
export function computeTierThresholds(
  tiers: readonly TierThresholdSource[],
  qualifyingPoints: readonly number[]
): ComputedTierThreshold[] {
  const sorted = qualifyingPoints.filter((points) => points > 0).sort((a, b) => a - b);
  return tiers.map((tier) => {
    const percentileThreshold = tier.percentileThreshold ?? 0;
    const percentilePoints =
      tier.percentileThreshold === null ? 0 : nearestRankPercentile(sorted, tier.percentileThreshold);
    return {
      tierId: tier.id,
      percentileThreshold,
      percentilePoints,
      minimumPoints: tier.minimumPoints,
      requiredPoints: Math.max(percentilePoints, tier.minimumPoints),
    };
  });
}

export type TierCandidate = {
  tierId: string;
  thresholdId: string;
  rank: number;
  requiredPoints: number;
  validityDays: number | null;
  isDefault: boolean;
};

// Highest-rank tier whose requirement the points meet. Falls back to the default tier.
export function resolveQualifyingTier<T extends TierCandidate>(candidates: readonly T[], points: number): T | null {
  const qualifying = candidates
    .filter((candidate) => points >= candidate.requiredPoints)
    .sort((a, b) => b.rank - a.rank);
  return qualifying[0] ?? candidates.find((candidate) => candidate.isDefault) ?? null;
}

export type MembershipAction = 'none' | 'assign' | 'promote' | 'renew' | 'downgrade';

export type CurrentMembershipState = {
  tierRank: number;
  endsAt: Date | null;
};

// Upgrades apply immediately. Renewals and downgrades apply only once the current membership has expired.
export function decideMembershipAction(
  current: CurrentMembershipState | null,
  target: { rank: number },
  now: Date
): MembershipAction {
  if (!current) return 'assign';
  if (target.rank > current.tierRank) return 'promote';
  const expired = current.endsAt !== null && current.endsAt <= now;
  if (!expired) return 'none';
  return target.rank === current.tierRank ? 'renew' : 'downgrade';
}

export function computeMembershipEndsAt(startsAt: Date, validityDays: number | null): Date | null {
  if (validityDays === null) return null;
  return new Date(startsAt.getTime() + validityDays * DAY_MS);
}
