import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getCustomerLoyalty } from '@/lib/loyalty';
import { loyaltyErrorResponse } from '@/lib/loyalty-http';

type RouteContext = {
  params: Promise<{ id: string }>;
};

// GET /api/loyalty/customers/[id]
export async function GET(_request: Request, { params }: RouteContext) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    return NextResponse.json(await getCustomerLoyalty(id));
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to fetch customer loyalty');
  }
}
