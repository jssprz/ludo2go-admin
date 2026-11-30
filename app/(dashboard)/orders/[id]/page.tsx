import { prisma } from '@jssprz/ludo2go-database';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ArrowLeft } from 'lucide-react';
import { cookies } from 'next/headers';
import {
  ADMIN_TIME_ZONE_COOKIE,
  formatDateInTimeZone,
  normalizeTimeZone,
} from '@/lib/date-time';
import { FulfillmentMethod } from '@prisma/client';
import { getLocale } from 'next-intl/server';
import { OrderStatusControl } from './order-status-control';
import { ShippingLabelButton } from './shipping-label-button';
import { OrderItemsControl } from './order-items-control';
import { readDeliveryProofs, readDeliveryRecipient } from '@/lib/delivery-proof';
import { paymentCommission } from '@/lib/payment-commissions';
import { getOrderProfits } from '@/lib/order-profit-data';
import { PickupCoordinationButton } from './pickup-coordination-button';
import { CustomerEmailButton } from './customer-email-button';

type PageProps = {
  params: Promise<{
    id: string;
  }>;
};

const LOGO_URL =
  'https://u2bzwczvuriijmfq.public.blob.vercel-storage.com/assets/jobys-logo-transparent-no-shadow-cropped.png';

const STATUS_COLORS: Record<string, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  confirmed: 'bg-blue-100 text-blue-800',
  processing: 'bg-purple-100 text-purple-800',
  ready_to_ship: 'bg-cyan-100 text-cyan-800',
  shipped: 'bg-indigo-100 text-indigo-800',
  delivered: 'bg-green-100 text-green-800',
  cancelled: 'bg-red-100 text-red-800',
};

export default async function OrderDetailPage({ params }: PageProps) {
  const { id } = await params;
  const cookieStore = await cookies();
  const timeZone = normalizeTimeZone(cookieStore.get(ADMIN_TIME_ZONE_COOKIE)?.value);
  const locale = await getLocale();
  const couriers = await prisma.courier.findMany({
    orderBy: { name: 'asc' },
    select: { id: true, name: true, trackingUrlTemplate: true }
  });

  if (!id) {
    notFound();
  }

  const order = await prisma.order.findFirst({
    where: { id },
    select: {
      id: true,
      status: true,
      courierId: true,
      courierTrackingNumber: true,
      createdAt: true,
      updatedAt: true,
      subtotal: true,
      tax: true,
      shipping: true,
      total: true,
      currency: true,
      notes: true,
      customer: {
        select: {
          firstName: true,
          lastName: true,
          email: true,
          phone: true,
        },
      },
      items: {
        select: {
          id: true,
          variantId: true,
          quantity: true,
          unitPrice: true,
          currency: true,
          isGift: true,
          giftReason: true,
          giftedAt: true,
          giftedBy: true,
          cancellations: {
            select: {
              id: true,
              quantity: true,
              reason: true,
              details: true,
              cancelledAt: true,
              actorId: true,
            },
            orderBy: { cancelledAt: 'desc' },
          },
          variant: {
            select: {
              id: true,
              sku: true,
              edition: true,
              mediaLinks: {
                where: {
                  role: 'primary',
                  media: { kind: 'image' },
                },
                select: {
                  media: {
                    select: { url: true },
                  },
                },
                orderBy: { sort: 'asc' },
                take: 1,
              },
              product: {
                select: {
                  name: true,
                  mediaLinks: {
                    where: {
                      role: 'primary',
                      media: { kind: 'image' },
                    },
                    select: {
                      media: {
                        select: { url: true },
                      },
                    },
                    orderBy: { sort: 'asc' },
                    take: 1,
                  },
                },
              },
            },
          },
          customizations: {
            select: {
              id: true,
              priceDelta: true,
              valueString: true,
              valueText: true,
              valueBoolean: true,
              valueDate: true,
              valueJson: true,
              group: true,
              option: true,
              selectedVariant: {
                select: {
                  sku: true,
                  product: {
                    select: {
                      name: true,
                    },
                  },
                },
              },
              selectedAddress: true,
            },
          },
        },
      },
      payments: { select: { id: true, method: true, amount: true, status: true }, orderBy: { createdAt: 'asc' } },
      fulfillmentMethod: true,
      shippingAddr: true,
      pickupLocation: true,
      statusHistory: {
        orderBy: { changedAt: 'desc' },
        select: {
          id: true,
          fromStatus: true,
          toStatus: true,
          changedAt: true,
          actorType: true,
          actorId: true,
          reason: true,
        },
      },
    },
  });

  if (!order) {
    notFound();
  }

  const orderProfit = (await getOrderProfits([order])).get(order.id)!;

  const historyActorIds = Array.from(new Set(order.statusHistory
    .map((entry) => entry.actorId)
    .filter((actorId): actorId is string => Boolean(actorId))));
  const historyActors = historyActorIds.length
    ? await prisma.adminUser.findMany({
      where: { id: { in: historyActorIds } },
      select: { id: true, email: true, firstName: true, lastName: true },
    })
    : [];
  const historyActorNames = new Map(historyActors.map((actor) => [
    actor.id,
    [actor.firstName, actor.lastName].filter(Boolean).join(' ') || actor.email,
  ]));

  function formatCurrency(amount: number, currency: string) {
    return new Intl.NumberFormat('es-CL', {
      style: 'currency',
      currency: currency,
    }).format(amount);
  }

  function formatDateTime(value: Date | string) {
    return formatDateInTimeZone(
      value,
      { dateStyle: 'medium', timeStyle: 'short' },
      locale,
      timeZone
    );
  }

  function formatDate(value: Date | string) {
    return formatDateInTimeZone(
      value,
      { dateStyle: 'medium' },
      locale,
      timeZone
    );
  }

  type AllocationEntry = {
    variantId: string;
    allocations: Array<{ locationId: string; quantity: number }>;
  };

  type DecrementEntry = {
    variantId: string;
    requestedQuantity: number;
    appliedQuantity: number;
    remainingQuantity: number;
    allocations: Array<{ locationId: string; quantity: number; source?: string }>;
  };

  let parsedNotes: Record<string, unknown> | null = null;
  let allocationPlan: AllocationEntry[] | null = null;
  let decrementPlan: DecrementEntry[] | null = null;
  let decrementPlanAt: string | null = null;

  if (order.notes) {
    try {
      const raw = JSON.parse(order.notes) as Record<string, unknown>;
      parsedNotes = raw;
      if (raw && typeof raw === 'object') {
        if ('shippingInventoryAllocationPlan' in raw && raw.shippingInventoryAllocationPlan != null) {
          allocationPlan = raw.shippingInventoryAllocationPlan as AllocationEntry[];
        }
        if ('finalAppliedDecrementPlan' in raw && raw.finalAppliedDecrementPlan != null) {
          decrementPlan = raw.finalAppliedDecrementPlan as DecrementEntry[];
        }
        if ('finalAppliedDecrementPlanAt' in raw && typeof raw.finalAppliedDecrementPlanAt === 'string') {
          decrementPlanAt = raw.finalAppliedDecrementPlanAt;
        }
      }
    } catch {
      // not JSON — render as plain text
    }
  }

  const locationIds = Array.from(
    new Set([
      ...(allocationPlan?.flatMap((e) => e.allocations.map((a) => a.locationId)) ?? []),
      ...(decrementPlan?.flatMap((e) => e.allocations.map((a) => a.locationId)) ?? []),
    ])
  );

  const allocationLocations =
    locationIds.length > 0
      ? await prisma.location.findMany({
        where: { id: { in: locationIds } },
        select: { id: true, name: true, code: true },
      })
      : [];

  const locationMap = Object.fromEntries(allocationLocations.map((l) => [l.id, l]));

  const deliveredHistory = await prisma.orderStatusHistory.findMany({
    where: { orderId: order.id, toStatus: 'delivered' },
    orderBy: { changedAt: 'asc' },
    select: { metadata: true },
  });
  const deliveryProofs = deliveredHistory
    .flatMap((entry) => readDeliveryProofs(entry.metadata))
    .map(({ pathname, uploadedAt }) => ({ pathname, uploadedAt }));
  const latestRecipient = readDeliveryRecipient(deliveredHistory.at(-1)?.metadata);
  const deliveryRecipient = latestRecipient ? { name: latestRecipient.name, idNumber: latestRecipient.idNumber } : null;
  const orderItemsForControl = order.items.map((item) => ({
    id: item.id,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
    isGift: item.isGift,
    giftReason: item.giftReason,
    cancelledQuantity: item.cancellations.reduce((sum, cancellation) => sum + cancellation.quantity, 0),
  }));

  let logoDataUrl: string | null = null;
  try {
    const res = await fetch(LOGO_URL);
    const type = res.headers.get('content-type') || '';
    if (res.ok && /image\/(png|jpeg)/.test(type)) {
      logoDataUrl = `data:${type};base64,${Buffer.from(await res.arrayBuffer()).toString('base64')}`;
    }
  } catch { }

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4">
        <Button asChild variant="outline" size="sm">
          <Link href="/orders">
            <ArrowLeft className="w-4 h-4 mr-2" />
            Back to Orders
          </Link>
        </Button>
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Order #{order.id.slice(0, 8)}
          </h1>
          <p className="text-muted-foreground">
            Created {formatDateTime(order.createdAt)}
          </p>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-4">
        {/* Order Status */}
        <Card>
          <CardHeader>
            <CardTitle>Order Status</CardTitle>
          </CardHeader>
          <CardContent>
            <OrderStatusControl orderId={order.id} status={order.status} courierTrackingNumber={order.courierTrackingNumber} courierId={order.courierId} couriers={couriers} deliveryProofs={deliveryProofs} deliveryRecipient={deliveryRecipient} />
            <p className="text-sm text-muted-foreground mt-2">
              Last updated: {formatDateTime(order.updatedAt)}
            </p>
          </CardContent>
        </Card>

        {/* Customer Information */}
        <Card>
          <CardHeader>
            <CardTitle>Customer</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div>
              <p className="font-medium">
                {order.customer
                  ? `${order.customer.firstName ?? ''} ${order.customer.lastName ?? ''}`.trim() || order.customer.email
                  : 'Guest / Missing customer'}
              </p>
              <p className="text-sm text-muted-foreground">{order.customer?.email ?? 'No email'}</p>
              {order.customer?.phone && (
                <p className="text-sm text-muted-foreground">{order.customer.phone}</p>
              )}
            </div>
            {order.status === 'pending' && (
              <CustomerEmailButton kind="abandoned_cart_reminder" orderId={order.id} email={order.customer?.email?.trim() || null} />
            )}
            {order.status === 'delivered' && (
              <CustomerEmailButton kind="product_review_request" orderId={order.id} email={order.customer?.email?.trim() || null} />
            )}
          </CardContent>
        </Card>

        {/* Despacho / Fulfillment */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle>Despacho</CardTitle>
              <Badge className={order.fulfillmentMethod === FulfillmentMethod.pickup ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'}>
                {order.fulfillmentMethod === FulfillmentMethod.pickup ? 'Retiro en tienda' : 'Envío a domicilio'}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            {order.fulfillmentMethod == FulfillmentMethod.delivery && order.shippingAddr && (
              <div className="text-sm space-y-1">
                <p>{`${order.shippingAddr.firstName} ${order.shippingAddr.lastName}`}</p>
                <p>{order.shippingAddr.phone}</p>
                <p>{order.shippingAddr.line1}</p>
                {order.shippingAddr.line2 && <p>{order.shippingAddr.line2}</p>}
                <p>
                  {order.shippingAddr.city}
                  {order.shippingAddr.region && `, ${order.shippingAddr.region}`}
                  {order.shippingAddr.postalCode && ` ${order.shippingAddr.postalCode}`}
                </p>
                <p>{order.shippingAddr.country}</p>
                {!order.courierId && (
                  <ShippingLabelButton
                    data={{
                      orderId: order.id,
                      recipient: `${order.shippingAddr.firstName} ${order.shippingAddr.lastName}`.trim(),
                      phone: order.shippingAddr.phone || null,
                      addressLines: [
                        order.shippingAddr.line1,
                        order.shippingAddr.line2,
                        [order.shippingAddr.city, order.shippingAddr.region].filter(Boolean).join(', ') +
                        (order.shippingAddr.postalCode ? ` ${order.shippingAddr.postalCode}` : ''),
                        order.shippingAddr.country,
                      ].filter((l): l is string => !!l),
                      date: formatDateTime(order.createdAt),
                      itemCount: order.items.reduce((n, i) => n + i.quantity, 0),
                      siteUrl: (process.env.NEXT_PUBLIC_BASE_URL || 'https://www.jobys.cl').replace(/\/+$/, ''),
                      logoDataUrl,
                    }}
                  />
                )}
              </div>
            )}
            {order.fulfillmentMethod === FulfillmentMethod.pickup && !['cancelled', 'delivered'].includes(order.status) && (
              <PickupCoordinationButton orderId={order.id} email={order.customer?.email?.trim() || null} />
            )}
            {order.fulfillmentMethod == FulfillmentMethod.pickup && order.pickupLocation && (
              <div className="text-sm space-y-1">
                <p>{order.pickupLocation.name}</p>
                <p>{order.pickupLocation.addressLine1}</p>
                {order.pickupLocation.addressLine2 && <p>{order.pickupLocation.addressLine2}</p>}
                <p>
                  {order.pickupLocation.city}
                  {order.pickupLocation.region && `, ${order.pickupLocation.region}`}
                  {order.pickupLocation.postalCode && ` ${order.pickupLocation.postalCode}`}
                </p>
                <p>{order.pickupLocation.country}</p>
                <p>{order.pickupLocation.description}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Status History */}
        <Card>
          <CardHeader>
            <CardTitle>Status History</CardTitle>
          </CardHeader>
          <CardContent>
            {order.statusHistory.length === 0 ? (
              <p className="text-sm text-muted-foreground">No status changes have been recorded for this order yet.</p>
            ) : (
              <ol className="space-y-4">
                {order.statusHistory.map((entry) => (
                  <li key={entry.id} className="flex flex-col gap-1 border-l-2 pl-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        {entry.fromStatus ? (
                          <Badge variant="outline" className={STATUS_COLORS[entry.fromStatus]}>{entry.fromStatus}</Badge>
                        ) : (
                          <span className="text-muted-foreground">Initial status</span>
                        )}
                        <span aria-hidden="true" className="text-muted-foreground">→</span>
                        <Badge className={STATUS_COLORS[entry.toStatus]}>{entry.toStatus}</Badge>
                      </div>
                      {entry.reason && <p className="text-sm text-muted-foreground">{entry.reason}</p>}
                      <p className="text-xs text-muted-foreground">
                        {entry.actorType === 'ADMIN'
                          ? historyActorNames.get(entry.actorId ?? '') ?? 'Admin'
                          : entry.actorType ?? 'System'}
                      </p>
                    </div>
                    <time className="text-xs text-muted-foreground">{formatDateTime(entry.changedAt)}</time>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {/* Order Summary */}
        <Card>
          <CardHeader>
            <CardTitle>Order Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex justify-between text-sm">
              <span>Subtotal:</span>
              <span>{formatCurrency(order.subtotal, order.currency)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span>Tax:</span>
              <span>{formatCurrency(order.tax, order.currency)}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span>Shipping:</span>
              <span>{formatCurrency(order.shipping, order.currency)}</span>
            </div>
            <div className="border-t pt-2 flex justify-between font-bold">
              <span>Total:</span>
              <span>{formatCurrency(order.total, order.currency)}</span>
            </div>
            <div className="border-t pt-3 space-y-2">
              <p className="text-sm font-semibold">Estimated gain breakdown</p>
              <div className="flex justify-between text-sm">
                <span>Total:</span>
                <span>{formatCurrency(order.total, order.currency)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>− Shipping:</span>
                <span>{formatCurrency(order.shipping, order.currency)}</span>
              </div>
              <div className="flex justify-between text-sm">
                <span>− Item costs:</span>
                <span>
                  {orderProfit.cost === null
                    ? 'Unavailable'
                    : formatCurrency(orderProfit.cost, order.currency)}
                </span>
              </div>
              {orderProfit.payments.length === 0 ? (
                <div className="flex justify-between text-sm">
                  <span>− Payment commission:</span>
                  <span>{formatCurrency(0, order.currency)}</span>
                </div>
              ) : (
                orderProfit.payments.map((payment, index) => {
                  const commission = order.status === 'cancelled' ? 0 : paymentCommission(payment);
                  return (
                    <div key={index} className="flex justify-between text-sm">
                      <span>− Commission ({payment.method}, {payment.status}):</span>
                      <span>{commission === null ? 'Unavailable' : formatCurrency(commission, order.currency)}</span>
                    </div>
                  );
                })
              )}
              {orderProfit.mercadoLibreCommission !== null && (
                <div className="flex justify-between text-sm">
                  <span>− Mercado Libre sale charge (15%, VAT included):</span>
                  <span>{formatCurrency(orderProfit.mercadoLibreCommission, order.currency)}</span>
                </div>
              )}
              <div className="border-t pt-2 flex justify-between font-bold">
                <span>= Estimated gain:</span>
                <span>
                  {orderProfit.total === null
                    ? 'Unavailable'
                    : formatCurrency(orderProfit.total, order.currency)}
                </span>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Generic Mercado Pago payments use the estimated instant-settlement rate (3.19% plus VAT). When payment records are absent, approved Mercado Pago details in notes are estimated on the order total, once regardless of attempt IDs. Webpay notes use the authorized amount and payment type: debit/prepaid 1.49% or credit 2.29%, plus VAT. Unknown commission rates are shown as unavailable.
            </p>
            <p className="text-xs text-muted-foreground">
              Estimated as the order total minus shipping minus the latest purchase order cost, as in Inventory (or the active cost price if there is no purchase). Uses available VAT details; payment commissions (gateway rate plus 19% VAT) are deducted, shipping is excluded and order-level discounts are included. Missing or mismatched costs are shown as unavailable.
            </p>
            <p className="text-xs text-muted-foreground">
              Orders linked to a customer whose email starts with “ml-” include a 15% Mercado Libre sale charge (VAT included), calculated on the order total excluding shipping.
            </p>
          </CardContent>
        </Card>

        {/* Order Items */}
        <Card>
          <CardHeader>
            <CardTitle>Order Items</CardTitle>
          </CardHeader>
          <CardContent>
            <OrderItemsControl orderId={order.id} currency={order.currency} items={orderItemsForControl} />
            <div className="space-y-4">
              {order.items.map((item) => {
                const itemProfit = orderProfit.lines.get(item.id);
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between border-b pb-4 last:border-0"
                  >
                    <div className="flex flex-1 items-start gap-3">
                      {(item.variant?.mediaLinks?.[0]?.media.url ?? item.variant?.product?.mediaLinks?.[0]?.media.url) && (
                        <img
                          src={item.variant?.mediaLinks?.[0]?.media.url ?? item.variant?.product?.mediaLinks?.[0]?.media.url}
                          alt={item.variant?.product?.name ?? item.variant?.sku ?? 'Order item'}
                          className="h-14 w-14 rounded object-cover border"
                        />
                      )}
                      <div className="flex-1">
                        <p className="font-medium">{item.variant?.product?.name ?? 'Unknown product'}</p>
                        <p className="text-sm text-muted-foreground">
                          SKU: {item.variant?.sku ?? '—'}
                          {item.variant?.edition && ` • ${item.variant.edition}`}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          Quantity: {Math.max(0, item.quantity - item.cancellations.reduce((sum, cancellation) => sum + cancellation.quantity, 0))}
                          {' / Ordered: '}
                          {item.quantity}
                        </p>
                        {item.isGift && (
                          <p className="text-xs text-green-700">
                            Gift item{item.giftReason ? ` • ${item.giftReason}` : ''}
                          </p>
                        )}
                        {item.cancellations.length > 0 && (
                          <div className="mt-1 space-y-1">
                            {item.cancellations.map((cancellation) => (
                              <p key={cancellation.id} className="text-xs text-red-700">
                                Cancelled {cancellation.quantity} ({cancellation.reason.replaceAll('_', ' ')})
                                {cancellation.details ? ` • ${cancellation.details}` : ''}
                              </p>
                            ))}
                          </div>
                        )}
                        {item.customizations.length > 0 && (
                          <div className="mt-2 space-y-1">
                            <p className="text-xs font-medium text-muted-foreground">
                              Customizations:
                            </p>
                            {item.customizations.map((customization) => {
                              const selectedValue =
                                customization.option?.label ??
                                (customization.selectedVariant
                                  ? `${customization.selectedVariant.product?.name ?? 'Unknown product'} (${customization.selectedVariant.sku})`
                                  : null) ??
                                (customization.selectedAddress
                                  ? [
                                    customization.selectedAddress.line1,
                                    customization.selectedAddress.line2,
                                    customization.selectedAddress.city,
                                    customization.selectedAddress.region,
                                    customization.selectedAddress.postalCode,
                                    customization.selectedAddress.country,
                                  ]
                                    .filter(Boolean)
                                    .join(', ')
                                  : null) ??
                                customization.valueString ??
                                customization.valueText ??
                                (customization.valueBoolean !== null
                                  ? customization.valueBoolean
                                    ? 'Yes'
                                    : 'No'
                                  : null) ??
                                (customization.valueDate
                                  ? formatDate(customization.valueDate)
                                  : null) ??
                                (customization.valueJson
                                  ? JSON.stringify(customization.valueJson)
                                  : 'Selected');

                              return (
                                <p key={customization.id} className="text-xs text-muted-foreground">
                                  <span className="font-medium text-foreground">
                                    {customization.group.name}:
                                  </span>{' '}
                                  {selectedValue}
                                  {customization.priceDelta !== 0 && (
                                    <span className="ml-1">
                                      ({customization.priceDelta > 0 ? '+' : '-'}
                                      {formatCurrency(
                                        Math.abs(customization.priceDelta),
                                        item.currency
                                      )})
                                    </span>
                                  )}
                                </p>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-medium">
                        {formatCurrency(
                          item.isGift
                            ? 0
                            : item.unitPrice * Math.max(0, item.quantity - item.cancellations.reduce((sum, cancellation) => sum + cancellation.quantity, 0)),
                          item.currency
                        )}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {formatCurrency(item.unitPrice, item.currency)} each
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Gain:{' '}
                        {itemProfit == null
                          ? 'Unavailable'
                          : formatCurrency(itemProfit, item.currency)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Shipping Inventory Allocation Plan */}
        {((allocationPlan && allocationPlan.length > 0) || (decrementPlan && decrementPlan.length > 0)) && (
          <Card>
            <CardHeader>
              <CardTitle>Inventory Allocation</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {allocationPlan && allocationPlan.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold">Shipping Inventory Allocation Plan</p>
                  {allocationPlan.map((entry, i) => (
                    <div key={i} className="rounded border p-3 space-y-2">
                      <p className="text-sm font-medium">
                        Variant: <span className="font-mono text-xs">{entry.variantId}</span>
                      </p>
                      <div className="space-y-1">
                        {entry.allocations.map((alloc, j) => {
                          const loc = locationMap[alloc.locationId];
                          return (
                            <div key={j} className="flex justify-between text-sm text-muted-foreground">
                              <span>
                                {loc ? (
                                  <>
                                    <span className="font-medium text-foreground">{loc.name}</span>
                                    <span className="ml-1 font-mono text-xs">({loc.code})</span>
                                  </>
                                ) : (
                                  <span className="font-mono text-xs">{alloc.locationId}</span>
                                )}
                              </span>
                              <span>Qty: <span className="font-medium text-foreground">{alloc.quantity}</span></span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {decrementPlan && decrementPlan.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-baseline gap-3">
                    <p className="text-sm font-semibold">Final Applied Decrement Plan</p>
                    {decrementPlanAt && (
                      <p className="text-xs text-muted-foreground">{formatDateTime(decrementPlanAt)}</p>
                    )}
                  </div>
                  {decrementPlan.map((entry, i) => (
                    <div key={i} className="rounded border p-3 space-y-2">
                      <p className="text-sm font-medium">
                        Variant: <span className="font-mono text-xs">{entry.variantId}</span>
                      </p>
                      <div className="flex gap-4 text-xs text-muted-foreground">
                        <span>Requested: <span className="font-medium text-foreground">{entry.requestedQuantity}</span></span>
                        <span>Applied: <span className="font-medium text-foreground">{entry.appliedQuantity}</span></span>
                        <span>Remaining: <span className="font-medium text-foreground">{entry.remainingQuantity}</span></span>
                      </div>
                      <div className="space-y-1">
                        {entry.allocations.map((alloc, j) => {
                          const loc = locationMap[alloc.locationId];
                          return (
                            <div key={j} className="flex justify-between text-sm text-muted-foreground">
                              <span>
                                {loc ? (
                                  <>
                                    <span className="font-medium text-foreground">{loc.name}</span>
                                    <span className="ml-1 font-mono text-xs">({loc.code})</span>
                                  </>
                                ) : (
                                  <span className="font-mono text-xs">{alloc.locationId}</span>
                                )}
                                {alloc.source && (
                                  <span className="ml-1 text-xs text-muted-foreground">· {alloc.source}</span>
                                )}
                              </span>
                              <span>Qty: <span className="font-medium text-foreground">{alloc.quantity}</span></span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Notes */}
        {order.notes && (
          <Card>
            <CardHeader>
              <CardTitle>Notes</CardTitle>
            </CardHeader>
            <CardContent>
              {parsedNotes ? (
                <pre className="text-xs bg-muted rounded p-3 overflow-auto whitespace-pre-wrap break-all">
                  {JSON.stringify(parsedNotes, null, 2)}
                </pre>
              ) : (
                <p className="text-sm">{order.notes}</p>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
