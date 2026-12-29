import type { PointsCalculationValue, PointsReasonValue } from '@/lib/loyalty-rules';

export const REASON_LABELS: Record<PointsReasonValue, string> = {
  order_purchase: 'Order purchase',
  review_created: 'Review created',
  social_post_approved: 'Social post approved',
  social_post_converted: 'Social post converted',
  referral: 'Referral',
  manual_adjustment: 'Manual adjustment',
  redemption: 'Redemption',
};

export type MembershipTierRow = {
  id: string;
  code: string;
  name: string;
  benefits: string[];
  _count: { memberships: number; pointsRules: number };
};

export type PointsRuleRow = {
  id: string;
  reason: PointsReasonValue;
  points: number;
  calculation: PointsCalculationValue;
  amountStep: number | null;
  isActive: boolean;
  membershipTierId: string | null;
  membershipTier: { id: string; name: string; code: string } | null;
};

export async function readErrorMessage(response: Response, fallback: string) {
  try {
    const body = await response.json();
    return typeof body.error === 'string' ? body.error : fallback;
  } catch {
    return fallback;
  }
}
