import type { PointsCalculationValue, PointsReasonValue } from '@/lib/loyalty-rules';

export const REASON_LABELS: Record<PointsReasonValue, string> = {
  order_purchase: 'Order purchase',
  review_created: 'Review created',
  review_voted: 'Review voted',
  social_post_approved: 'Social post approved',
  social_post_converted: 'Social post converted',
  referral: 'Referral',
  manual_adjustment: 'Manual adjustment',
  redemption: 'Redemption',
};

export const MEMBERSHIP_REASON_LABELS: Record<string, string> = {
  registration: 'Registration',
  automatic_promotion: 'Promotion',
  automatic_renewal: 'Renewal',
  automatic_downgrade: 'Downgrade',
  manual_assignment: 'Manual assignment',
};

export type MembershipTierThresholdRow = {
  percentileThreshold: number | null;
  percentilePoints: number;
  minimumPoints: number;
  requiredPoints: number;
  validFrom: string | Date;
};

export type MembershipTierRow = {
  id: string;
  code: string;
  name: string;
  icon: string | null;
  color: string | null;
  benefits: string[];
  rank: number;
  percentileThreshold: number | null;
  minimumPoints: number;
  validityDays: number | null;
  isDefault: boolean;
  isActive: boolean;
  thresholds: MembershipTierThresholdRow[];
  _count: { memberships: number; pointsRules: number };
};

export type MembershipEvaluationRow = {
  id: string;
  createdAt: string | Date;
  windowStartsAt: string | Date;
  windowEndsAt: string | Date;
  eligibleCustomerCount: number;
  thresholds: {
    percentileThreshold: number | null;
    percentilePoints: number;
    minimumPoints: number;
    requiredPoints: number;
    tier: { id: string; code: string; name: string; rank: number };
  }[];
};

export type MembershipHistoryRow = {
  id: string;
  startsAt: string | Date;
  endsAt: string | Date | null;
  active: boolean;
  assignmentReason: string;
  tier: { id: string; name: string; code: string };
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
