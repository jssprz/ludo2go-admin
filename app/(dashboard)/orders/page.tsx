import { prisma } from '@jssprz/ludo2go-database';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Plus } from 'lucide-react';
import { OrdersTable } from './orders-table';
import { getOrderProfits } from '@/lib/order-profit-data';
import { summarizeDeliveredOrdersByMonth } from '@/lib/delivered-orders-summary';
import { DeliveredOrdersChart } from './delivered-orders-chart';

export default async function OrdersPage() {
  const orders = await prisma.order.findMany({
    select: {
      id: true,
      status: true,
      fulfillmentMethod: true,
      total: true,
      shipping: true,
      notes: true,
      payments: { select: { method: true, amount: true, status: true } },
      currency: true,
      createdAt: true,
      items: {
        select: {
          id: true,
          variantId: true,
          quantity: true,
          unitPrice: true,
          currency: true,
          isGift: true,
          cancellations: { select: { quantity: true } },
          variant: {
            select: {
              id: true,
              sku: true,
              mediaLinks: {
                where: { role: 'primary', media: { kind: 'image' } },
                select: { media: { select: { url: true } } },
                orderBy: { sort: 'asc' },
                take: 1,
              },
              product: {
                select: {
                  id: true,
                  name: true,
                  mediaLinks: {
                    where: { role: 'primary', media: { kind: 'image' } },
                    select: { media: { select: { url: true } } },
                    orderBy: { sort: 'asc' },
                    take: 1,
                  },
                },
              },
            },
          },
        },
      },
      customer: {
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
        },
      },
    },
    orderBy: {
      createdAt: 'desc',
    },
  });
  const orderProfits = await getOrderProfits(orders);
  const tableOrders = orders.map((order) => ({
    ...order,
    profit: orderProfits.get(order.id)?.total ?? null,
  }));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Orders</h1>
          <p className="text-muted-foreground">
            Manage customer orders and update their status. Estimated gain is based on item sale prices minus historical unit costs.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" asChild>
            <Link href="/orders/mercadolibre">
              <Plus className="h-4 w-4 mr-2" />
              Create ML Order
            </Link>
          </Button>
          <Button asChild>
            <Link href="/orders/manual">
              <Plus className="h-4 w-4 mr-2" />
              Create Manual Order
            </Link>
          </Button>
        </div>
      </div>

      <DeliveredOrdersChart months={summarizeDeliveredOrdersByMonth(tableOrders)} />

      <OrdersTable orders={tableOrders} />
    </div>
  );
}
