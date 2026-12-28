import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { assignMembership } from '@/lib/loyalty';
import { loyaltyErrorResponse } from '@/lib/loyalty-http';

type RouteContext = {
  params: Promise<{ id: string }>;
};

const isEmpty = (value: unknown) => value === undefined || value === null || value === '';

function isInvalidDate(value: unknown) {
  return !isEmpty(value) && Number.isNaN(new Date(value as string).getTime());
}

// POST /api/loyalty/customers/[id]/membership replaces the active membership; tierId null ends it
export async function POST(request: Request, { params }: RouteContext) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();

    if (body.tierId !== null && typeof body.tierId !== 'string') {
      return NextResponse.json({ error: 'tierId must be a string or null' }, { status: 400 });
    }
    if (isInvalidDate(body.startsAt) || isInvalidDate(body.endsAt)) {
      return NextResponse.json({ error: 'startsAt and endsAt must be valid dates' }, { status: 400 });
    }

    const membership = await assignMembership(id, {
      tierId: body.tierId || null,
      startsAt: isEmpty(body.startsAt) ? undefined : new Date(body.startsAt),
      endsAt: isEmpty(body.endsAt) ? null : new Date(body.endsAt),
    });
    return NextResponse.json(membership);
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to update membership');
  }
}
