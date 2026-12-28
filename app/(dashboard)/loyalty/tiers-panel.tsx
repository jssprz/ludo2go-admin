'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { readErrorMessage, type MembershipTierRow } from './loyalty-labels';

type TierFormState = { id: string | null; code: string; name: string; benefits: string };

const emptyForm: TierFormState = { id: null, code: '', name: '', benefits: '' };

export function TiersPanel({ tiers }: { tiers: MembershipTierRow[] }) {
  const router = useRouter();
  const [form, setForm] = useState<TierFormState>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const startEdit = (tier: MembershipTierRow) => {
    setError(null);
    setForm({ id: tier.id, code: tier.code, name: tier.name, benefits: tier.benefits.join('\n') });
  };

  const save = async () => {
    setSaving(true);
    setError(null);
    const body = {
      code: form.code,
      name: form.name,
      benefits: form.benefits.split('\n').map((line) => line.trim()).filter(Boolean),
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
              <TableHead>Name</TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Benefits</TableHead>
              <TableHead className="text-right">Members</TableHead>
              <TableHead className="text-right">Rules</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {tiers.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-muted-foreground">
                  No membership tiers yet.
                </TableCell>
              </TableRow>
            )}
            {tiers.map((tier) => (
              <TableRow key={tier.id}>
                <TableCell className="font-medium">{tier.name}</TableCell>
                <TableCell className="font-mono text-xs">{tier.code}</TableCell>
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
        <div className="space-y-2">
          <Label htmlFor="tier-name">Name</Label>
          <Input id="tier-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="tier-code">Code</Label>
          <Input id="tier-code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="tier-benefits">Benefits (one per line)</Label>
          <Textarea
            id="tier-benefits"
            rows={5}
            value={form.benefits}
            onChange={(e) => setForm({ ...form, benefits: e.target.value })}
          />
        </div>
        {error && <p className="text-sm text-destructive">{error}</p>}
        <div className="flex gap-2">
          <Button onClick={save} disabled={saving || !form.code.trim() || !form.name.trim()}>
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
