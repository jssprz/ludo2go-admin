'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { AUTOMATIC_POINTS_REASONS, type PointsCalculationValue, type PointsReasonValue } from '@/lib/loyalty-rules';
import { REASON_LABELS, readErrorMessage, type MembershipTierRow, type PointsRuleRow } from './loyalty-labels';

const GLOBAL_TIER = '';

export function RulesPanel({ tiers, rules }: { tiers: MembershipTierRow[]; rules: PointsRuleRow[] }) {
  const router = useRouter();
  const [reason, setReason] = useState<PointsReasonValue>(AUTOMATIC_POINTS_REASONS[0]);
  const [tierId, setTierId] = useState(GLOBAL_TIER);
  const [points, setPoints] = useState('');
  const [calculation, setCalculation] = useState<PointsCalculationValue>('fixed');
  const [amountStep, setAmountStep] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    setError(null);
    const response = await fetch('/api/loyalty/rules', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reason,
        points: Number(points),
        calculation,
        amountStep: calculation === 'per_amount' ? Number(amountStep) : null,
        membershipTierId: tierId || null,
        isActive,
      }),
    });
    setSaving(false);
    if (!response.ok) {
      setError(await readErrorMessage(response, 'Failed to save rule'));
      return;
    }
    setPoints('');
    setAmountStep('');
    router.refresh();
  };

  const remove = async (rule: PointsRuleRow) => {
    if (!window.confirm('Delete this points rule?')) return;
    setError(null);
    const response = await fetch(`/api/loyalty/rules/${rule.id}`, { method: 'DELETE' });
    if (!response.ok) {
      setError(await readErrorMessage(response, 'Failed to delete rule'));
      return;
    }
    router.refresh();
  };

  const pointsValid = /^\d+$/.test(points) && Number(points) >= 0;
  const stepValid = calculation === 'fixed' || (/^\d+$/.test(amountStep) && Number(amountStep) > 0);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Reason</TableHead>
              <TableHead>Tier</TableHead>
              <TableHead className="text-right">Points</TableHead>
              <TableHead>Calculation</TableHead>
              <TableHead>Status</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rules.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="text-center text-muted-foreground">
                  No points rules yet.
                </TableCell>
              </TableRow>
            )}
            {rules.map((rule) => (
              <TableRow key={rule.id}>
                <TableCell className="font-medium">{REASON_LABELS[rule.reason]}</TableCell>
                <TableCell>{rule.membershipTier?.name ?? 'All customers'}</TableCell>
                <TableCell className="text-right">{rule.points}</TableCell>
                <TableCell>
                  {rule.calculation === 'per_amount' ? `Per ${rule.amountStep} units` : 'Fixed'}
                </TableCell>
                <TableCell>{rule.isActive ? 'Active' : 'Inactive'}</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" onClick={() => remove(rule)}>Delete</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="space-y-4 rounded-md border p-4">
        <h2 className="font-semibold">Set points rule</h2>
        <p className="text-xs text-muted-foreground">
          Saving a rule for an existing reason and tier replaces its points.
        </p>
        <div className="space-y-2">
          <Label htmlFor="rule-reason">Reason</Label>
          <select
            id="rule-reason"
            className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            value={reason}
            onChange={(e) => setReason(e.target.value as PointsReasonValue)}
          >
            {AUTOMATIC_POINTS_REASONS.map((value) => (
              <option key={value} value={value}>{REASON_LABELS[value]}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="rule-tier">Tier</Label>
          <select
            id="rule-tier"
            className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            value={tierId}
            onChange={(e) => setTierId(e.target.value)}
          >
            <option value={GLOBAL_TIER}>All customers</option>
            {tiers.map((tier) => (
              <option key={tier.id} value={tier.id}>{tier.name}</option>
            ))}
          </select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="rule-points">{calculation === 'per_amount' ? 'Points per step' : 'Points'}</Label>
          <Input id="rule-points" inputMode="numeric" value={points} onChange={(e) => setPoints(e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="rule-calculation">Calculation</Label>
          <select
            id="rule-calculation"
            className="h-9 w-full rounded-md border bg-background px-3 text-sm"
            value={calculation}
            onChange={(e) => setCalculation(e.target.value as PointsCalculationValue)}
          >
            <option value="fixed">Fixed points</option>
            <option value="per_amount">Per amount step</option>
          </select>
        </div>
        {calculation === 'per_amount' && (
          <div className="space-y-2">
            <Label htmlFor="rule-step">Amount step</Label>
            <Input id="rule-step" inputMode="numeric" value={amountStep} onChange={(e) => setAmountStep(e.target.value)} />
          </div>
        )}
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} />
          Active
        </label>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <Button onClick={save} disabled={saving || !pointsValid || !stepValid}>
          {saving ? 'Saving...' : 'Save rule'}
        </Button>
      </div>
    </div>
  );
}
