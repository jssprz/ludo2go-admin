export type InventoryActiveCartOwner =
  | { type: 'customer'; id: string; name: string; email: string }
  | { type: 'visitor'; id: string };

export interface InventoryActiveCartItem {
  id: string;
  variantId: string;
  productName: string;
  sku: string;
  quantity: number;
  type: string;
}

export interface InventoryActiveCart {
  id: string;
  updatedAt: string;
  owner: InventoryActiveCartOwner | null;
  variantQuantity: number;
  items: InventoryActiveCartItem[];
}

export interface InventoryActiveCarts {
  carts: InventoryActiveCart[];
  hasMore: boolean;
}

export type VisitorCustomerIdentity = { customerId: string; identifiedCount: number };

// Mirrors the customer cart rule: a cart without a customer belongs to a customer only when its visitor identified exactly one customer.
export function resolveCartCustomerId(
  cart: { customerId: string | null; visitorId: string | null },
  identities: ReadonlyMap<string, VisitorCustomerIdentity>
): string | null {
  if (cart.customerId) return cart.customerId;
  if (!cart.visitorId) return null;
  const identity = identities.get(cart.visitorId);
  return identity?.identifiedCount === 1 ? identity.customerId : null;
}
