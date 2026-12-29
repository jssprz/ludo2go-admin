'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { readErrorMessage, type MembershipTierRow } from './loyalty-labels';

type TierFormState = {
  id: string | null;
  code: string;
  name: string;
  icon: string;
  color: string;
  benefits: string;
  rank: string;
  percentileThreshold: string;
  minimumPoints: string;
  validityDays: string;
  isDefault: boolean;
  isActive: boolean;
};

const emptyForm: TierFormState = {
  id: null,
  code: '',
  name: '',
  icon: '',
  color: '',
  benefits: '',
  rank: '',
  percentileThreshold: '',
  minimumPoints: '0',
  validityDays: '',
  isDefault: false,
  isActive: true,
};

const optionalNumber = (value: string) => (value.trim() === '' ? null : Number(value));

const HEX_COLOR = /^#[0-9a-fA-F]{6}$/;
const isValidColor = (value: string) => value.trim() === '' || HEX_COLOR.test(value.trim());

const currentRequiredPoints = (tier: MembershipTierRow) =>
  tier.thresholds.length > 0 ? tier.thresholds[0].requiredPoints : null;

export function TiersPanel({ tiers }: { tiers: MembershipTierRow[] }) {
  const router = useRouter();
  const [form, setForm] = useState<TierFormState>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const startEdit = (tier: MembershipTierRow) => {
    setError(null);
    setForm({
      id: tier.id,
      code: tier.code,
      name: tier.name,
      icon: tier.icon ?? '',
      color: tier.color ?? '',
      benefits: tier.benefits.join('\n'),
      rank: String(tier.rank),
      percentileThreshold: tier.percentileThreshold === null ? '' : String(tier.percentileThreshold),
      minimumPoints: String(tier.minimumPoints),
      validityDays: tier.validityDays === null ? '' : String(tier.validityDays),
      isDefault: tier.isDefault,
      isActive: tier.isActive,
    });
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    const body = {
      code: form.code,
      name: form.name,
      icon: form.icon.trim() || null,
      color: form.color.trim() || null,
      benefits: form.benefits.split('\n').map((line) => line.trim()).filter(Boolean),
      rank: Number(form.rank),
      percentileThreshold: optionalNumber(form.percentileThreshold),
      minimumPoints: Number(form.minimumPoints),
      validityDays: optionalNumber(form.validityDays),
      isDefault: form.isDefault,
      isActive: form.isActive,
    };
    const response = await fetch(form.id ? `/api/loyalty/tiers/${form.id}` : '/api/loyalty/tiers', {
      method: form.id ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    setSaving(false);
    if (!response.ok) {
      setError(await readErrorMessage(response, 'Failed to save tier'));
      return;
    }
    setForm(emptyForm);
    router.refresh();
  };

  const remove = async (tier: MembershipTierRow) => {
    if (!window.confirm(`Delete tier "${tier.name}"?`)) return;
    setError(null);
    const response = await fetch(`/api/loyalty/tiers/${tier.id}`, { method: 'DELETE' });
    if (!response.ok) {
      setError(await readErrorMessage(response, 'Failed to delete tier'));
      return;
    }
    router.refresh();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Rank</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Code</TableHead>
              <TableHead className="text-right">Required points</TableHead>
              <TableHead>Validity</TableHead>
              <TableHead>Benefits</TableHead>
              <TableHead className="text-right">Members</TableHead>
              <TableHead className="text-right">Rules</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {tiers.length === 0 && (
              <TableRow>
                <TableCell colSpan={9} className="text-center text-muted-foreground">
                  No membership tiers yet.
                </TableCell>
              </TableRow>
            )}
            {tiers.map((tier) => (
              <TableRow key={tier.id} className={tier.isActive ? undefined : 'opacity-60'}>
                <TableCell>{tier.rank}</TableCell>
                <TableCell className="font-medium">
                  <span className="inline-flex items-center gap-2">
                    {tier.color && (
                      <span
                        aria-hidden
                        className="inline-block h-3 w-3 rounded-full border"
                        style={{ backgroundColor: tier.color }}
                      />
                    )}
                    {tier.icon && <span>{tier.icon}</span>}
                    {tier.name}
                  </span>
                  {tier.isDefault && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs">default</span>}
                  {!tier.isActive && <span className="ml-2 text-xs text-muted-foreground">inactive</span>}
                </TableCell>
                <TableCell className="font-mono text-xs">{tier.code}</TableCell>
                <TableCell className="text-right font-mono">{currentRequiredPoints(tier) ?? '—'}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {tier.validityDays ? `${tier.validityDays} days` : 'No expiry'}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{tier.benefits.join(', ') || '—'}</TableCell>
                <TableCell className="text-right">{tier._count.memberships}</TableCell>
                <TableCell className="text-right">{tier._count.pointsRules}</TableCell>
                <TableCell className="space-x-2 text-right">
                  <Button variant="outline" size="sm" onClick={() => startEdit(tier)}>Edit</Button>
                  <Button variant="ghost" size="sm" onClick={() => remove(tier)}>Delete</Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <div className="space-y-4 rounded-md border p-4">
        <h2 className="font-semibold">{form.id ? 'Edit tier' : 'New tier'}</h2>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-2">
            <Label htmlFor="tier-name">Name</Label>
            <Input id="tier-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tier-code">Code</Label>
            <Input id="tier-code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-2">
            <Label htmlFor="tier-rank">Rank (higher is better)</Label>
            <Input
              id="tier-rank"
              inputMode="numeric"
              value={form.rank}
              onChange={(e) => setForm({ ...form, rank: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tier-percentile">Percentile (0–100, empty = none)</Label>
            <Input
              id="tier-percentile"
              inputMode="numeric"
              value={form.percentileThreshold}
              onChange={(e) => setForm({ ...form, percentileThreshold: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tier-minimum">Minimum points</Label>
            <Input
              id="tier-minimum"
              inputMode="numeric"
              value={form.minimumPoints}
              onChange={(e) => setForm({ ...form, minimumPoints: e.target.value })}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tier-validity">Validity in days (empty = no expiry)</Label>
            <Input
              id="tier-validity"
              inputMode="numeric"
              value={form.validityDays}
              onChange={(e) => setForm({ ...form, validityDays: e.target.value })}
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-2">
            <Label htmlFor="tier-icon">Icon (emoji or short text, optional)</Label>
            <Input id="tier-icon" maxLength={50} value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="tier-color">Color (hex, optional)</Label>
            <div className="flex items-center gap-2">
              <span
                aria-hidden
                className="inline-block h-6 w-6 shrink-0 rounded border"
                style={{ backgroundColor: isValidColor(form.color) && form.color.trim() ? form.color.trim() : 'transparent' }}
              />
              <Input
                id="tier-color"
                placeholder="#1E90FF"
                value={form.color}
                aria-invalid={!isValidColor(form.color)}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
              />
            </div>
          </div>
        </div>
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
            />
            Default tier
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
            />
            Active
          </label>
        </div>
        {form.id && (
          <p className="text-xs text-muted-foreground">
            Required points are recalculated by the membership evaluation job; they are not edited here.
          </p>
        )}
        <div className="space-y-2">
          <Label htmlFor="tier-benefits">Benefits (one per line)</Label>
          <Textarea
            id="tier-benefits"
            rows={4}
            value={form.benefits}
            onChange={(e) => setForm({ ...form, benefits: e.target.value })}
          />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="flex gap-2">
          <Button
            onClick={save}
            disabled={saving || !form.code.trim() || !form.name.trim() || !/^\d+$/.test(form.rank) || !isValidColor(form.color)}
          >
            {saving ? 'Saving...' : form.id ? 'Save changes' : 'Create tier'}
          </Button>
          {form.id && (
            <Button variant="outline" onClick={() => setForm(emptyForm)}>Cancel</Button>
          )}
        </div>
      </div>
    </div>
  );
}
