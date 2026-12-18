'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { ChevronDown, Filter } from 'lucide-react';
import type { CartListRow, CartListStatus } from '@/lib/cart-list';
import { topItemsByQuantity } from '@/lib/top-items';
import { TopItemsPanel } from '@/components/top-items-panel';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuCheckboxItem, DropdownMenuContent, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

type Props = {
  carts: CartListRow[];
  hasMore: boolean;
};

const CART_STATUSES: CartListStatus[] = ['active', 'abandoned'];

const STATUS_COLORS: Record<CartListStatus, string> = {
  active: 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200',
  abandoned: 'bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200',
};

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' }).format(amount);
}

function getOwnerLabel(owner: CartListRow['owner']) {
  if (!owner) return 'Anonymous';
  return owner.type === 'customer' ? owner.name : `Visitor ${owner.id.slice(0, 8)}...`;
}

export function CartsTable({ carts, hasMore }: Props) {
  const [selectedStatuses, setSelectedStatuses] = useState<Set<CartListStatus>>(() => new Set(CART_STATUSES));
  const visibleCarts = useMemo(() => carts.filter((cart) => selectedStatuses.has(cart.status)), [carts, selectedStatuses]);
  const topItems = useMemo(() => topItemsByQuantity(visibleCarts.flatMap((cart) => cart.items.map((item) => ({
    variantId: item.variantId,
    name: item.productName,
    sku: item.sku,
    imageUrl: item.imageUrl,
    quantity: item.quantity,
  })))), [visibleCarts]);
  const estimatedGain = useMemo(() => {
    let amount = 0;
    let unavailable = 0;
    for (const cart of visibleCarts) {
      if (cart.estimatedGain === null) {
        unavailable += 1;
      } else {
        amount += cart.estimatedGain;
      }
    }
    return { amount, unavailable };
  }, [visibleCarts]);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-semibold">Carts with items</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {visibleCarts.length} shown{hasMore ? ' (only the first 200 carts are loaded)' : ''}. Subtotals use the unit price recorded when each item was added, or the current retail price when none was recorded.
          </p>
          {visibleCarts.length > 0 && (
            <p className="mt-1 text-sm">
              <span className="font-medium">Estimated gain: {formatCurrency(estimatedGain.amount)}</span>
              {estimatedGain.unavailable > 0 && <span className="ml-1 text-muted-foreground">({estimatedGain.unavailable} unavailable)</span>}
            </p>
          )}
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" className="shrink-0">
              <Filter className="mr-2 h-4 w-4" />
              Status ({selectedStatuses.size}/{CART_STATUSES.length})
              <ChevronDown className="ml-2 h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>Show carts with status</DropdownMenuLabel>
            <DropdownMenuSeparator />
            {CART_STATUSES.map((status) => (
              <DropdownMenuCheckboxItem
                key={status}
                checked={selectedStatuses.has(status)}
                onCheckedChange={(checked) => {
                  setSelectedStatuses((current) => {
                    const next = new Set(current);
                    if (checked) {
                      next.add(status);
                    } else {
                      next.delete(status);
                    }
                    return next;
                  });
                }}
                onSelect={(event) => event.preventDefault()}
              >
                {status}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <TopItemsPanel items={topItems} />
      {visibleCarts.length === 0 ? (
        <div className="border rounded-lg p-8 text-center text-muted-foreground">
          {carts.length === 0 ? 'No active or abandoned carts.' : 'No carts match the selected statuses.'}
        </div>
      ) : (
        <div className="border rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cart ID</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead>Items</TableHead>
                <TableHead>Subtotal</TableHead>
                <TableHead>Estimated gain</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Last activity</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleCarts.map((cart) => {
                const totalUnits = cart.items.reduce((sum, item) => sum + item.quantity, 0);
                return (
                  <TableRow key={cart.id}>
                    <TableCell className="font-mono text-xs">{cart.id.slice(0, 8)}...</TableCell>
                    <TableCell>
                      {cart.owner?.type === 'customer' ? (
                        <Link href={`/customers/${cart.owner.id}`} className="flex flex-col hover:underline">
                          <span className="font-medium text-sm">{getOwnerLabel(cart.owner)}</span>
                          <span className="text-xs text-muted-foreground">{cart.owner.email}</span>
                        </Link>
                      ) : (
                        <span className="text-sm text-muted-foreground">{getOwnerLabel(cart.owner)}</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        {cart.items.slice(0, 2).map((item) => (
                          <div key={item.id} className="flex items-center gap-2 text-xs">
                            {item.imageUrl && (
                              <img src={item.imageUrl} alt={item.productName || item.sku} className="h-7 w-7 rounded object-cover border" />
                            )}
                            <span>
                              {item.quantity}x {item.productName || item.sku}
                            </span>
                          </div>
                        ))}
                        {cart.items.length > 2 && <span className="text-xs text-muted-foreground">+{cart.items.length - 2} more</span>}
                        <span className="text-xs text-muted-foreground">{totalUnits} units</span>
                      </div>
                    </TableCell>
                    <TableCell className="font-medium">
                      {cart.subtotal.unpricedItems === cart.items.length ? (
                        <span className="text-muted-foreground">Unavailable</span>
                      ) : (
                        <div className="flex flex-col">
                          <span>{formatCurrency(cart.subtotal.amount)}</span>
                          {cart.subtotal.unpricedItems > 0 && (
                            <span className="text-xs font-normal text-muted-foreground">({cart.subtotal.unpricedItems} without price)</span>
                          )}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="font-medium">
                      {cart.estimatedGain === null ? (
                        <span className="text-muted-foreground">Unavailable</span>
                      ) : (
                        formatCurrency(cart.estimatedGain)
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge className={STATUS_COLORS[cart.status]}>{cart.status}</Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="text-sm">{new Date(cart.updatedAt).toLocaleDateString()}</span>
                        <span className="text-xs text-muted-foreground">{new Date(cart.updatedAt).toLocaleTimeString()}</span>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
