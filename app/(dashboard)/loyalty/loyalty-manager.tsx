'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { MembershipEvaluationRow, MembershipTierRow, PointsRuleRow } from './loyalty-labels';
import { TiersPanel } from './tiers-panel';
import { RulesPanel } from './rules-panel';
import { CustomersPanel } from './customers-panel';
import { EvaluationsPanel } from './evaluations-panel';

type LoyaltyManagerProps = {
  tiers: MembershipTierRow[];
  rules: PointsRuleRow[];
  evaluations: MembershipEvaluationRow[];
};

export function LoyaltyManager({ tiers, rules, evaluations }: LoyaltyManagerProps) {
  return (
    <Tabs defaultValue="customers" className="space-y-4">
      <TabsList>
        <TabsTrigger value="customers">Customers</TabsTrigger>
        <TabsTrigger value="tiers">Membership tiers</TabsTrigger>
        <TabsTrigger value="evaluations">Membership evaluations</TabsTrigger>
        <TabsTrigger value="rules">Points rules</TabsTrigger>
      </TabsList>

      <TabsContent value="customers">
        <CustomersPanel tiers={tiers} />
      </TabsContent>
      <TabsContent value="tiers">
        <TiersPanel tiers={tiers} />
      </TabsContent>
      <TabsContent value="evaluations">
        <EvaluationsPanel tiers={tiers} evaluations={evaluations} />
      </TabsContent>
      <TabsContent value="rules">
        <RulesPanel tiers={tiers} rules={rules} />
      </TabsContent>
    </Tabs>
  );
}
