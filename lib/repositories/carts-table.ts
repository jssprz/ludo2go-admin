import 'server-only';
import { prisma } from '@jssprz/ludo2go-database';
import { getCartActivityCutoff } from '../cart-activity';
import { getCartListStatus, summarizeCartSubtotal, type CartListOwner, type CartsTable } from '../cart-list';
import { resolveCartCustomerId } from '../inventory-active-carts';
import { getOrderProfits } from '../order-profit-data';
import { getVisitorCustomerIdentities } from './visitor-customer-identities';

export const CARTS_TABLE_LIMIT = 200;

const CART_CURRENCY = 'CLP';

const primaryImage = {
  where: { role: 'primary', media: { kind: 'image' } },
  select: { media: { select: { url: true } } },
  orderBy: { sort: 'asc' },
  take: 1,
} as const;

// Same base retail price the customer cart and customer list use when an item has no recorded price.
async function getCurrentRetailPrices(variantIds: string[], now: Date): Promise<Map<string, number>> {
  const prices = new Map<string, number>();
  if (variantIds.length === 0) return prices;
  const rows = await prisma.price.findMany({
    where: {
      variantId: { in: variantIds },
      currency: CART_CURRENCY,
      type: 'retail',
      active: true,
      priceBookId: null,
      channelId: null,
      region: null,
      AND: [
        { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
        { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
      ],
    },
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    select: { variantId: true, amount: true },
  });
  for (const row of rows) {
    if (!prices.has(row.variantId)) prices.set(row.variantId, row.amount);
  }
  return prices;
}

function customerName(customer: { firstName: string | null; lastName: string | null; email: string }) {
  return [customer.firstName, customer.lastName].filter(Boolean).join(' ') || customer.email;
}

export async function getCartsTable(now = new Date()): Promise<CartsTable> {
  const cutoff = getCartActivityCutoff(now);
  const carts = await prisma.cart.findMany({
    where: {
      status: { in: ['active', 'abandoned'] },
      items: { some: {} },
    },
    orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    take: CARTS_TABLE_LIMIT + 1,
    select: {
      id: true,
      updatedAt: true,
      visitorId: true,
      customerId: true,
      items: {
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          quantity: true,
          unitPriceAtAdd: true,
          updatedAt: true,
          variant: {
            select: {
              id: true,
              sku: true,
              mediaLinks: primaryImage,
              product: {
                select: {
                  name: true,
                  mediaLinks: primaryImage,
                },
              },
            },
          },
        },
      },
    },
  });

  const visitorIds = Array.from(new Set(
    carts.filter((cart) => !cart.customerId && cart.visitorId).map((cart) => cart.visitorId!)
  ));
  const identities = await getVisitorCustomerIdentities(visitorIds);

  const visibleCarts = carts.slice(0, CARTS_TABLE_LIMIT);
  const customerIds = Array.from(new Set(
    visibleCarts.map((cart) => resolveCartCustomerId(cart, identities)).filter((id): id is string => id !== null)
  ));
  const customers = customerIds.length > 0
    ? await prisma.customer.findMany({
      where: { id: { in: customerIds } },
      select: { id: true, firstName: true, lastName: true, email: true },
    })
    : [];
  const customersById = new Map(customers.map((customer) => [customer.id, customer]));

  const currentPrices = await getCurrentRetailPrices(
    Array.from(new Set(visibleCarts.flatMap((cart) => cart.items
      .filter((item) => item.unitPriceAtAdd === null)
      .map((item) => item.variant.id)))),
    now
  );
  const unitPriceOf = (item: { unitPriceAtAdd: number | null; variant: { id: string } }) =>
    item.unitPriceAtAdd ?? currentPrices.get(item.variant.id) ?? null;

  // Carts have no shipping, payments or marketplace fees, so the gain is the subtotal minus item costs.
  const profits = await getOrderProfits(visibleCarts.map((cart) => ({
    id: cart.id,
    status: 'pending',
    createdAt: now,
    currency: CART_CURRENCY,
    total: summarizeCartSubtotal(cart.items.map((item) => ({
      quantity: item.quantity,
      unitPrice: unitPriceOf(item),
    }))).amount,
    shipping: 0,
    payments: [],
    items: cart.items.map((item) => ({
      id: item.id,
      variantId: item.variant.id,
      quantity: item.quantity,
      unitPrice: unitPriceOf(item) ?? 0,
      currency: CART_CURRENCY,
      isGift: false,
      cancellations: [],
    })),
  })));

  return {
    hasMore: carts.length > CARTS_TABLE_LIMIT,
    carts: visibleCarts.map((cart) => {
      const customer = customersById.get(resolveCartCustomerId(cart, identities) ?? '');
      let owner: CartListOwner | null = null;
      if (customer) {
        owner = { type: 'customer', id: customer.id, name: customerName(customer), email: customer.email };
      } else if (cart.visitorId) {
        owner = { type: 'visitor', id: cart.visitorId };
      }

      const items = cart.items.map((item) => ({
        id: item.id,
        variantId: item.variant.id,
        productName: item.variant.product.name,
        sku: item.variant.sku,
        quantity: item.quantity,
        unitPrice: unitPriceOf(item),
        imageUrl: item.variant.mediaLinks[0]?.media.url ?? item.variant.product.mediaLinks[0]?.media.url ?? null,
      }));

      const subtotal = summarizeCartSubtotal(items);
      return {
        id: cart.id,
        updatedAt: cart.updatedAt.toISOString(),
        status: getCartListStatus({ updatedAt: cart.updatedAt, items: cart.items }, cutoff),
        owner,
        items,
        subtotal,
        estimatedGain: subtotal.unpricedItems > 0 ? null : profits.get(cart.id)?.total ?? null,
      };
    }),
  };
}
