export const POINTS_REASONS = [
  'order_purchase',
  'review_created',
  'review_voted',
  'social_post_approved',
  'social_post_converted',
  'referral',
  'manual_adjustment',
  'redemption',
] as const;

export type PointsReasonValue = (typeof POINTS_REASONS)[number];

// Reasons an admin can award by rule. Manual awards take an explicit amount instead.
export const AUTOMATIC_POINTS_REASONS = [
  'order_purchase',
  'review_created',
  'review_voted',
  'social_post_approved',
  'social_post_converted',
  'referral',
] as const satisfies readonly PointsReasonValue[];

export const POINTS_CALCULATIONS = ['fixed', 'per_amount'] as const;

export type PointsCalculationValue = (typeof POINTS_CALCULATIONS)[number];

export type PointsRuleLike = {
  reason: string;
  points: number;
  calculation?: PointsCalculationValue;
  amountStep?: number | null;
  membershipTierId: string | null;
  isActive: boolean;
};

export function isPointsCalculation(value: unknown): value is PointsCalculationValue {
  return typeof value === 'string' && (POINTS_CALCULATIONS as readonly string[]).includes(value);
}

// `fixed` awards `points` flat; `per_amount` awards `points` for every `amountStep` of base amount.
export function validateRuleCalculation(calculation: string, amountStep: number | null): string | null {
  if (calculation === 'per_amount') {
    return amountStep !== null && amountStep > 0 ? null : 'amountStep is required for per-amount rules';
  }
  return null;
}

// Returns null when a per-amount rule has no base amount to calculate from.
// Shipping and tax never earn points, and promo discounts reduce the base.
export function orderPointsBaseAmount(order: { subtotal: number; promoDiscount: number }): number {
  return Math.max(0, order.subtotal - order.promoDiscount);
}

export function calculateRulePoints(rule: PointsRuleLike, baseAmount: number | undefined): number | null {
  if (rule.calculation !== 'per_amount') return rule.points;
  if (baseAmount === undefined || !rule.amountStep) return null;
  return Math.floor(baseAmount / rule.amountStep) * rule.points;
}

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
