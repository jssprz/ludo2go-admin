import { getCartsTable } from '@/lib/repositories/carts-table';
import { CartsTable } from './carts-table';

export default async function CartsPage() {
  const { carts, hasMore } = await getCartsTable();

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Carts</h1>
        <p className="text-muted-foreground">
          Active and abandoned carts with items. A cart is active when it or one of its items was updated in the last 30 days.
        </p>
      </div>

      <CartsTable carts={carts} hasMore={hasMore} />
    </div>
  );
}
