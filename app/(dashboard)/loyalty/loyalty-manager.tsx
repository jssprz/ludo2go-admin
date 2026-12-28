'use client';

import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { MembershipTierRow, PointsRuleRow } from './loyalty-labels';
import { TiersPanel } from './tiers-panel';
import { RulesPanel } from './rules-panel';
import { CustomersPanel } from './customers-panel';

type LoyaltyManagerProps = {
  tiers: MembershipTierRow[];
  rules: PointsRuleRow[];
};

export function LoyaltyManager({ tiers, rules }: LoyaltyManagerProps) {
  return (
    <Tabs defaultValue="customers" className="space-y-4">
      <TabsList>
        <TabsTrigger value="customers">Customers</TabsTrigger>
        <TabsTrigger value="tiers">Membership tiers</TabsTrigger>
        <TabsTrigger value="rules">Points rules</TabsTrigger>
      </TabsList>

      <TabsContent value="customers">
        <CustomersPanel tiers={tiers} />
      </TabsContent>
      <TabsContent value="tiers">
        <TiersPanel tiers={tiers} />
      </TabsContent>
      <TabsContent value="rules">
        <RulesPanel tiers={tiers} rules={rules} />
      </TabsContent>
    </Tabs>
  );
}
