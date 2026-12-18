import { getCartActivityCutoff } from './cart-activity';

export type CartListStatus = 'active' | 'abandoned';

export type CartListOwner =
  | { type: 'customer'; id: string; name: string; email: string }
  | { type: 'visitor'; id: string };

export interface CartListItem {
  id: string;
  variantId: string;
  productName: string;
  sku: string;
  quantity: number;
  unitPrice: number | null;
  imageUrl: string | null;
}

export interface CartListRow {
  id: string;
  updatedAt: string;
  status: CartListStatus;
  owner: CartListOwner | null;
  items: CartListItem[];
  subtotal: CartSubtotal;
  estimatedGain: number | null;
}

export interface CartSubtotal {
  amount: number;
  unpricedItems: number;
}

export interface CartsTable {
  carts: CartListRow[];
  hasMore: boolean;
}

// Mirrors cartActivityStatusSql: a cart is active when it or any of its items was updated within the inactivity window.
export function getCartListStatus(
  cart: { updatedAt: Date; items: Array<{ updatedAt: Date }> },
  cutoff = getCartActivityCutoff()
): CartListStatus {
  const recent = cart.updatedAt > cutoff || cart.items.some((item) => item.updatedAt > cutoff);
  return recent ? 'active' : 'abandoned';
}

export function summarizeCartSubtotal(
  items: Array<{ quantity: number; unitPrice: number | null }>
): CartSubtotal {
  let amount = 0;
  let unpricedItems = 0;
  for (const item of items) {
    if (item.unitPrice === null) {
      unpricedItems += 1;
    } else {
      amount += item.unitPrice * item.quantity;
    }
  }
  return { amount, unpricedItems };
}
