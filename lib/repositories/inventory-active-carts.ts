import 'server-only';
import { prisma } from '@jssprz/ludo2go-database';
import { activeCartWhere, getCartActivityCutoff } from '../cart-activity';
import { getVisitorCustomerIdentities } from './visitor-customer-identities';
import {
  resolveCartCustomerId,
  type InventoryActiveCart,
  type InventoryActiveCartOwner,
  type InventoryActiveCarts,
} from '../inventory-active-carts';

export const INVENTORY_ACTIVE_CARTS_LIMIT = 200;

function customerName(customer: { firstName: string | null; lastName: string | null; email: string }) {
  return [customer.firstName, customer.lastName].filter(Boolean).join(' ') || customer.email;
}

export async function getInventoryActiveCarts(
  variantId: string,
  now = new Date()
): Promise<InventoryActiveCarts> {
  const carts = await prisma.cart.findMany({
    where: {
      AND: [
        activeCartWhere(getCartActivityCutoff(now)),
        { items: { some: { variantId, type: 'purchase' } } },
      ],
    },
    orderBy: [{ updatedAt: 'desc' }, { id: 'asc' }],
    take: INVENTORY_ACTIVE_CARTS_LIMIT + 1,
    select: {
      id: true,
      updatedAt: true,
      visitorId: true,
      customerId: true,
      items: {
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          variantId: true,
          quantity: true,
          type: true,
          variant: {
            select: { sku: true, product: { select: { name: true } } },
          },
        },
      },
    },
  });

  const visitorIds = Array.from(new Set(
    carts.filter((cart) => !cart.customerId && cart.visitorId).map((cart) => cart.visitorId!)
  ));
  const identities = await getVisitorCustomerIdentities(visitorIds);

  const customerIds = Array.from(new Set(
    carts.map((cart) => resolveCartCustomerId(cart, identities)).filter((id): id is string => id !== null)
  ));
  const customers = customerIds.length > 0
    ? await prisma.customer.findMany({
      where: { id: { in: customerIds } },
      select: { id: true, firstName: true, lastName: true, email: true },
    })
    : [];
  const customersById = new Map(customers.map((customer) => [customer.id, customer]));

  const result: InventoryActiveCart[] = carts.slice(0, INVENTORY_ACTIVE_CARTS_LIMIT).map((cart) => {
    const customer = customersById.get(resolveCartCustomerId(cart, identities) ?? '');
    let owner: InventoryActiveCartOwner | null = null;
    if (customer) {
      owner = { type: 'customer', id: customer.id, name: customerName(customer), email: customer.email };
    } else if (cart.visitorId) {
      owner = { type: 'visitor', id: cart.visitorId };
    }

    return {
      id: cart.id,
      updatedAt: cart.updatedAt.toISOString(),
      owner,
      variantQuantity: cart.items
        .filter((item) => item.variantId === variantId && item.type === 'purchase')
        .reduce((sum, item) => sum + item.quantity, 0),
      items: cart.items.map((item) => ({
        id: item.id,
        variantId: item.variantId,
        productName: item.variant.product.name,
        sku: item.variant.sku,
        quantity: item.quantity,
        type: item.type,
      })),
    };
  });

  return { carts: result, hasMore: carts.length > INVENTORY_ACTIVE_CARTS_LIMIT };
}
