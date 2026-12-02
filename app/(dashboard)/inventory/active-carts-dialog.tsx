'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, Package } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import type { InventoryActiveCarts } from '@/lib/inventory-active-carts';

type Props = {
  variantId: string;
  productName: string;
  sku: string;
  inCartsQuantity: number;
  watch: boolean;
};

const dateFormat = new Intl.DateTimeFormat('es-CL', { dateStyle: 'medium', timeStyle: 'short' });

function OwnerLabel({ owner }: { owner: InventoryActiveCarts['carts'][number]['owner'] }) {
  if (!owner) return <span className="text-muted-foreground">Unknown owner</span>;
  if (owner.type === 'visitor') {
    return (
      <span>
        Anonymous visitor <span className="font-mono text-xs text-muted-foreground">{owner.id}</span>
      </span>
    );
  }
  return (
    <span className="min-w-0">
      <Link href={`/customers/${owner.id}`} className="font-medium hover:underline">{owner.name}</Link>
      <span className="ml-2 break-all text-xs text-muted-foreground">{owner.email}</span>
    </span>
  );
}

export function ActiveCartsDialog({ variantId, productName, sku, inCartsQuantity, watch }: Props) {
  const [open, setOpen] = useState(false);
  const [details, setDetails] = useState<InventoryActiveCarts | null>(null);
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    setDetails(null);
    setError(false);
    async function load() {
      try {
        const response = await fetch(`/api/inventory/${encodeURIComponent(variantId)}/active-carts`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) throw new Error('activeCartsUnavailable');
        const result: InventoryActiveCarts = await response.json();
        if (!controller.signal.aborted) setDetails(result);
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [open, variantId, revision]);

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          className="rounded-md font-medium underline-offset-4 hover:underline"
          aria-label={`View active carts for ${productName}`}
        >
          {watch
            ? <Badge className="bg-amber-100 text-amber-800">{inCartsQuantity} · Watch</Badge>
            : inCartsQuantity}
        </button>
      </DialogTrigger>
      <DialogContent className="min-w-0 max-w-[calc(100vw-2rem)] sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Active carts</DialogTitle>
          <DialogDescription className="break-all">
            {productName} <span className="font-mono text-xs">{sku}</span>
          </DialogDescription>
        </DialogHeader>
        <div className="max-h-[65vh] min-w-0 overflow-y-auto">
          {error ? (
            <div role="alert" className="space-y-3 py-4">
              <p className="text-sm text-destructive">Active carts could not be loaded.</p>
              <Button variant="outline" onClick={() => setRevision((value) => value + 1)}>Try again</Button>
            </div>
          ) : !details ? (
            <div role="status" className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Loading active carts…
            </div>
          ) : details.carts.length === 0 ? (
            <p className="py-8 text-sm text-muted-foreground">No active carts contain this product.</p>
          ) : (
            <div className="space-y-6">
              {details.carts.map((cart) => (
                <section key={cart.id} className="min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-2 text-sm">
                    <OwnerLabel owner={cart.owner} />
                    <div className="text-right text-xs text-muted-foreground">
                      <div>Last update: {dateFormat.format(new Date(cart.updatedAt))}</div>
                      <div>{cart.variantQuantity} × this product</div>
                    </div>
                  </div>
                  <ul className="divide-y">
                    {cart.items.map((item) => {
                      const isThisProduct = item.variantId === variantId;
                      return (
                        <li
                          key={item.id}
                          className={`flex items-start gap-3 py-2 text-sm ${isThisProduct ? 'font-semibold' : ''}`}
                        >
                          <Package className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                          <div className="min-w-0 flex-1">
                            <p className="break-words">{item.productName}</p>
                            <p className="break-all font-mono text-xs text-muted-foreground">{item.sku}</p>
                          </div>
                          <div className="shrink-0 text-right text-xs tabular-nums">
                            <div>Qty {item.quantity}</div>
                            {item.type !== 'purchase' && <div className="text-muted-foreground">{item.type}</div>}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
              {details.hasMore && (
                <p role="status" className="text-sm text-muted-foreground">
                  Only the first 200 carts are shown.
                </p>
              )}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
