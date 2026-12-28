export const POINTS_REASONS = [
  'order_purchase',
  'review_created',
  'social_post_approved',
  'referral',
  'manual_adjustment',
  'redemption',
] as const;

export type PointsReasonValue = (typeof POINTS_REASONS)[number];

// Reasons an admin can award by rule. Manual awards take an explicit amount instead.
export const AUTOMATIC_POINTS_REASONS = [
  'order_purchase',
  'review_created',
  'social_post_approved',
  'referral',
] as const satisfies readonly PointsReasonValue[];

export type PointsRuleLike = {
  reason: string;
  points: number;
  membershipTierId: string | null;
  isActive: boolean;
};

export type MembershipLike = {
  startsAt: Date;
  endsAt: Date | null;
  active: boolean;
};

export function isPointsReason(value: unknown): value is PointsReasonValue {
  return typeof value === 'string' && (POINTS_REASONS as readonly string[]).includes(value);
}

export function isAutomaticPointsReason(value: unknown): boolean {
  return typeof value === 'string' && (AUTOMATIC_POINTS_REASONS as readonly string[]).includes(value);
}

// A tier-specific active rule overrides the global (membershipTierId null) rule for that reason.
export function resolvePointsRule<T extends PointsRuleLike>(
  rules: readonly T[],
  reason: string,
  tierId: string | null
): T | null {
  const active = rules.filter((rule) => rule.isActive && rule.reason === reason);
  if (tierId) {
    const tierRule = active.find((rule) => rule.membershipTierId === tierId);
    if (tierRule) return tierRule;
  }
  return active.find((rule) => rule.membershipTierId === null) ?? null;
}

export function isMembershipActive(membership: MembershipLike, now: Date): boolean {
  if (!membership.active) return false;
  if (membership.startsAt.getTime() > now.getTime()) return false;
  return membership.endsAt === null || membership.endsAt.getTime() > now.getTime();
}

// Returns the error message, or null when the redemption is allowed.
export function validateRedemption(balance: number, amount: number): string | null {
  if (!Number.isInteger(amount) || amount <= 0) return 'amount must be a positive integer';
  if (amount > balance) return `insufficient points: balance is ${balance}`;
  return null;
}

export function parsePositiveInteger(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : null;
}

export function parseNonNegativeInteger(value: unknown): number | null {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) && n >= 0 ? n : null;
}
