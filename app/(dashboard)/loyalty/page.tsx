import { listMembershipTiers, listPointsRules } from '@/lib/loyalty';
import { listMembershipEvaluations } from '@/lib/loyalty-membership';
import { LoyaltyManager } from './loyalty-manager';
import type { MembershipEvaluationRow, MembershipTierRow, PointsRuleRow } from './loyalty-labels';

export const metadata = {
  title: 'Loyalty',
  description: 'Manage membership tiers, points rules, points and redemptions',
};

export default async function LoyaltyPage() {
  const [tiers, rules, evaluations] = await Promise.all([
    listMembershipTiers(),
    listPointsRules(),
    listMembershipEvaluations(),
  ]);

  const tierRows: MembershipTierRow[] = tiers.map((tier) => ({
    id: tier.id,
    code: tier.code,
    name: tier.name,
    icon: tier.icon,
    color: tier.color,
    benefits: Array.isArray(tier.benefits)
      ? tier.benefits.filter((item): item is string => typeof item === 'string')
      : [],
    rank: tier.rank,
    percentileThreshold: tier.percentileThreshold,
    minimumPoints: tier.minimumPoints,
    validityDays: tier.validityDays,
    isDefault: tier.isDefault,
    isActive: tier.isActive,
    thresholds: tier.thresholds,
    _count: tier._count,
  }));

  const ruleRows: PointsRuleRow[] = rules.map((rule) => ({
    id: rule.id,
    reason: rule.reason,
    points: rule.points,
    isActive: rule.isActive,
    membershipTierId: rule.membershipTierId,
    membershipTier: rule.membershipTier,
    calculation: rule.calculation,
    amountStep: rule.amountStep,
  }));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Loyalty</h1>
        <p className="text-sm text-muted-foreground">
          Membership tiers, points rules, and customer points and redemptions.
        </p>
      </div>

      <LoyaltyManager tiers={tierRows} rules={ruleRows} evaluations={evaluations} />
    </div>
  );
}
