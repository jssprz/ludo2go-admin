'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { POINTS_REASONS, type PointsReasonValue } from '@/lib/loyalty-rules';
import { MEMBERSHIP_REASON_LABELS, REASON_LABELS, readErrorMessage, type MembershipTierRow } from './loyalty-labels';

type CustomerResult = { id: string; email: string; firstName: string | null; lastName: string | null };

type LedgerEntry = {
  id: string;
  amount: number;
  reason: PointsReasonValue;
  note: string | null;
  createdAt: string;
};

type MembershipEntry = {
  id: string;
  active: boolean;
  startsAt: string;
  endsAt: string | null;
  assignmentReason: string;
  tier: { id: string; name: string; code: string };
};

type CustomerSummary = {
  customer: CustomerResult;
  balance: number;
  qualifyingPoints: number;
  activeMembership: MembershipEntry | null;
  memberships: MembershipEntry[];
  ledger: LedgerEntry[];
};

const AWARD_REASONS = POINTS_REASONS.filter((reason) => reason !== 'redemption');

const selectClass = 'h-9 w-full rounded-md border bg-background px-3 text-sm';

export function CustomersPanel({ tiers }: { tiers: MembershipTierRow[] }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CustomerResult[]>([]);
  const [summary, setSummary] = useState<CustomerSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [tierId, setTierId] = useState('');
  const [startsAt, setStartsAt] = useState('');
  const [endsAt, setEndsAt] = useState('');

  const [pointsType, setPointsType] = useState<'award' | 'redeem'>('award');
  const [reason, setReason] = useState<PointsReasonValue>(AWARD_REASONS[0]);
  const [amount, setAmount] = useState('');
  const [baseAmount, setBaseAmount] = useState('');
  const [note, setNote] = useState('');

  const loadCustomer = async (customerId: string) => {
    setBusy(true);
    setError(null);
    const response = await fetch(`/api/loyalty/customers/${customerId}`);
    setBusy(false);
    if (!response.ok) {
      setError(await readErrorMessage(response, 'Failed to load customer'));
      return;
    }
    setSummary(await response.json());
    setResults([]);
  };

  const search = async () => {
    setBusy(true);
    setError(null);
    const response = await fetch(`/api/customers/search?search=${encodeURIComponent(query)}`);
    setBusy(false);
    if (!response.ok) {
      setError(await readErrorMessage(response, 'Search failed'));
      return;
    }
    const body = await response.json();
    setResults(body.customers ?? []);
  };

  const submit = async (url: string, body: unknown, fallback: string) => {
    if (!summary) return;
    setBusy(true);
    setError(null);
    const response = await fetch(`/api/loyalty/customers/${summary.customer.id}${url}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    setBusy(false);
    if (!response.ok) {
      setError(await readErrorMessage(response, fallback));
      return false;
    }
    await loadCustomer(summary.customer.id);
    router.refresh();
    return true;
  };

  const assignMembership = async () => {
    const ok = await submit(
      '/membership',
      {
        tierId: tierId || null,
        startsAt: startsAt ? new Date(startsAt).toISOString() : undefined,
        endsAt: endsAt ? new Date(endsAt).toISOString() : undefined,
      },
      'Failed to update membership',
    );
    if (ok) {
      setStartsAt('');
      setEndsAt('');
    }
  };

  const submitPoints = async () => {
    const body =
      pointsType === 'award'
        ? {
            type: 'award',
            reason,
            amount: amount ? Number(amount) : undefined,
            baseAmount: baseAmount ? Number(baseAmount) : undefined,
            note: note || undefined,
          }
        : { type: 'redeem', amount: Number(amount), note: note || undefined };
    const ok = await submit('/points', body, 'Failed to save points');
    if (ok) {
      setAmount('');
      setBaseAmount('');
      setNote('');
    }
  };

  const amountOptional = pointsType === 'award' && reason !== 'manual_adjustment';
  const pointsValid = (amountOptional && amount === '') || (/^\d+$/.test(amount) && Number(amount) > 0);

  return (
    <div className="space-y-6">
      <div className="flex max-w-xl gap-2">
        <Input
          placeholder="Search customer by email or name (min. 2 characters)"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && query.trim().length >= 2 && search()}
        />
        <Button onClick={search} disabled={busy || query.trim().length < 2}>Search</Button>
      </div>

      {results.length > 0 && (
        <ul className="max-w-xl divide-y rounded-md border">
          {results.map((customer) => (
            <li key={customer.id}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm hover:bg-muted"
                onClick={() => loadCustomer(customer.id)}
              >
                <span className="font-medium">{[customer.firstName, customer.lastName].filter(Boolean).join(' ') || customer.email}</span>
                <span className="ml-2 text-muted-foreground">{customer.email}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {error && <p className="text-sm text-destructive">{error}</p>}

      {summary && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-6">
            <div>
              <p className="text-sm text-muted-foreground">Customer</p>
              <p className="font-medium">{summary.customer.email}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Points balance</p>
              <p className="text-2xl font-bold">{summary.balance}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Qualifying points (last 365 days)</p>
              <p className="text-2xl font-bold">{summary.qualifyingPoints}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Membership level</p>
              <p className="font-medium">
                {summary.activeMembership ? summary.activeMembership.tier.name : 'None'}
              </p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Membership expires</p>
              <p className="font-medium">
                {summary.activeMembership
                  ? summary.activeMembership.endsAt
                    ? new Date(summary.activeMembership.endsAt).toLocaleDateString()
                    : 'No expiry'
                  : '—'}
              </p>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-4 rounded-md border p-4">
              <h2 className="font-semibold">Membership</h2>
              <div className="space-y-2">
                <Label htmlFor="member-tier">Tier (empty ends the current membership)</Label>
                <select id="member-tier" className={selectClass} value={tierId} onChange={(e) => setTierId(e.target.value)}>
                  <option value="">No membership</option>
                  {tiers.map((tier) => (
                    <option key={tier.id} value={tier.id}>{tier.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-2">
                  <Label htmlFor="member-starts">Starts</Label>
                  <Input id="member-starts" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="member-ends">Ends (optional)</Label>
                  <Input id="member-ends" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} />
                </div>
              </div>
              <Button onClick={assignMembership} disabled={busy}>
                {tierId ? 'Assign membership' : 'End membership'}
              </Button>
            </div>

            <div className="space-y-4 rounded-md border p-4">
              <h2 className="font-semibold">Points</h2>
              <div className="space-y-2">
                <Label htmlFor="points-type">Operation</Label>
                <select
                  id="points-type"
                  className={selectClass}
                  value={pointsType}
                  onChange={(e) => setPointsType(e.target.value as 'award' | 'redeem')}
                >
                  <option value="award">Award points</option>
                  <option value="redeem">Redeem points</option>
                </select>
              </div>
              {pointsType === 'award' && (
                <div className="space-y-2">
                  <Label htmlFor="points-reason">Reason</Label>
                  <select
                    id="points-reason"
                    className={selectClass}
                    value={reason}
                    onChange={(e) => setReason(e.target.value as PointsReasonValue)}
                  >
                    {AWARD_REASONS.map((value) => (
                      <option key={value} value={value}>{REASON_LABELS[value]}</option>
                    ))}
                  </select>
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="points-amount">
                  Amount{pointsType === 'award' && reason !== 'manual_adjustment' ? ' (optional, defaults to the rule)' : ''}
                </Label>
                <Input id="points-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="points-base">Base amount (for per-amount rules)</Label>
                <Input id="points-base" inputMode="numeric" value={baseAmount} onChange={(e) => setBaseAmount(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="points-note">Note</Label>
                <Input id="points-note" value={note} onChange={(e) => setNote(e.target.value)} />
              </div>
              <Button onClick={submitPoints} disabled={busy || !pointsValid}>
                {pointsType === 'award' ? 'Award points' : 'Redeem points'}
              </Button>
            </div>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-md border">
              <h2 className="border-b px-4 py-2 font-semibold">Membership history</h2>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tier</TableHead>
                    <TableHead>Starts</TableHead>
                    <TableHead>Ends</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Reason</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.memberships.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground">No memberships.</TableCell>
                    </TableRow>
                  )}
                  {summary.memberships.map((membership) => (
                    <TableRow key={membership.id}>
                      <TableCell>{membership.tier.name}</TableCell>
                      <TableCell>{new Date(membership.startsAt).toLocaleDateString()}</TableCell>
                      <TableCell>{membership.endsAt ? new Date(membership.endsAt).toLocaleDateString() : '—'}</TableCell>
                      <TableCell>
                        {membership.id === summary.activeMembership?.id ? 'Active' : 'Ended'}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {MEMBERSHIP_REASON_LABELS[membership.assignmentReason] ?? membership.assignmentReason}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="rounded-md border">
              <h2 className="border-b px-4 py-2 font-semibold">Points ledger</h2>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Reason</TableHead>
                    <TableHead>Note</TableHead>
                    <TableHead className="text-right">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {summary.ledger.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center text-muted-foreground">No points yet.</TableCell>
                    </TableRow>
                  )}
                  {summary.ledger.map((entry) => (
                    <TableRow key={entry.id}>
                      <TableCell>{new Date(entry.createdAt).toLocaleDateString()}</TableCell>
                      <TableCell>{REASON_LABELS[entry.reason]}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{entry.note ?? '—'}</TableCell>
                      <TableCell className="text-right font-mono">{entry.amount > 0 ? `+${entry.amount}` : entry.amount}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
