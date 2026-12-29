'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { readErrorMessage, type MembershipEvaluationRow, type MembershipTierRow } from './loyalty-labels';

type EvaluateResult = { customers: number; actions: Record<string, number> };

const formatDate = (value: string | Date) => new Date(value).toLocaleString();

export function EvaluationsPanel({
  tiers,
  evaluations,
}: {
  tiers: MembershipTierRow[];
  evaluations: MembershipEvaluationRow[];
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<'calculate' | 'evaluate' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const trigger = async (action: 'calculate' | 'evaluate') => {
    setBusy(action);
    setError(null);
    setMessage(null);
    const response = await fetch('/api/loyalty/evaluations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action }),
    });
    setBusy(null);
    if (!response.ok) {
      setError(await readErrorMessage(response, 'Failed to run membership job'));
      return;
    }
    const result = await response.json();
    if (action === 'evaluate') {
      const evaluated = result as EvaluateResult;
      const summary = Object.entries(evaluated.actions)
        .filter(([, count]) => count > 0)
        .map(([name, count]) => `${name}: ${count}`)
        .join(', ');
      setMessage(`Evaluated ${evaluated.customers} customers${summary ? ` (${summary})` : ''}.`);
    } else {
      setMessage('Thresholds calculated.');
    }
    router.refresh();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => trigger('calculate')} disabled={busy !== null}>
          {busy === 'calculate' ? 'Calculating...' : 'Calculate thresholds'}
        </Button>
        <Button onClick={() => trigger('evaluate')} disabled={busy !== null}>
          {busy === 'evaluate' ? 'Evaluating...' : 'Evaluate memberships'}
        </Button>
        <p className="text-sm text-muted-foreground">
          Thresholds use points earned in the last 365 days. Evaluation promotes, renews, or downgrades memberships.
        </p>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
      {message && <p className="text-sm">{message}</p>}

      <div className="rounded-md border">
        <h2 className="border-b px-4 py-2 font-semibold">Current thresholds</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Rank</TableHead>
              <TableHead>Tier</TableHead>
              <TableHead className="text-right">Percentile</TableHead>
              <TableHead className="text-right">Percentile points</TableHead>
              <TableHead className="text-right">Minimum points</TableHead>
              <TableHead className="text-right">Required points</TableHead>
              <TableHead>Valid from</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {tiers.every((tier) => tier.thresholds.length === 0) && (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-muted-foreground">
                  No thresholds calculated yet.
                </TableCell>
              </TableRow>
            )}
            {tiers.map((tier) =>
              tier.thresholds.map((threshold) => (
                <TableRow key={`${tier.id}-${String(threshold.validFrom)}`}>
                  <TableCell>{tier.rank}</TableCell>
                  <TableCell className="font-medium">{tier.name}</TableCell>
                  <TableCell className="text-right">
                    {threshold.percentileThreshold === null ? '—' : `${threshold.percentileThreshold}%`}
                  </TableCell>
                  <TableCell className="text-right font-mono">{threshold.percentilePoints}</TableCell>
                  <TableCell className="text-right font-mono">{threshold.minimumPoints}</TableCell>
                  <TableCell className="text-right font-mono font-semibold">{threshold.requiredPoints}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{formatDate(threshold.validFrom)}</TableCell>
                </TableRow>
              )),
            )}
          </TableBody>
        </Table>
      </div>

      <div className="rounded-md border">
        <h2 className="border-b px-4 py-2 font-semibold">Calculation history</h2>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Calculated</TableHead>
              <TableHead>Window</TableHead>
              <TableHead className="text-right">Eligible customers</TableHead>
              <TableHead>Thresholds</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {evaluations.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground">
                  No calculations yet.
                </TableCell>
              </TableRow>
            )}
            {evaluations.map((evaluation) => (
              <TableRow key={evaluation.id}>
                <TableCell>{formatDate(evaluation.createdAt)}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {formatDate(evaluation.windowStartsAt)} – {formatDate(evaluation.windowEndsAt)}
                </TableCell>
                <TableCell className="text-right">{evaluation.eligibleCustomerCount}</TableCell>
                <TableCell className="text-sm">
                  {evaluation.thresholds
                    .map((threshold) => `${threshold.tier.name}: ${threshold.requiredPoints}`)
                    .join(' · ') || '—'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
