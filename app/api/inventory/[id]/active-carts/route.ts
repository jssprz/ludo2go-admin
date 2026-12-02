import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getInventoryActiveCarts } from '@/lib/repositories/inventory-active-carts';

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET /api/inventory/:id/active-carts
export async function GET(_request: Request, context: RouteContext) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { id: variantId } = await context.params;
  if (!variantId || variantId.length > 200) {
    return NextResponse.json({ error: 'Invalid variant id' }, { status: 400 });
  }

  try {
    const result = await getInventoryActiveCarts(variantId);
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ error: 'Could not load active carts' }, { status: 500 });
  }
}
