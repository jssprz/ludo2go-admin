import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getAdminUserIdFromSession } from '@/lib/admin-audit';
import { awardPoints, redeemPoints } from '@/lib/loyalty';
import { loyaltyErrorResponse } from '@/lib/loyalty-http';
import { isPointsReason, parsePositiveInteger, type PointsReasonValue } from '@/lib/loyalty-rules';

type RouteContext = {
  params: Promise<{ id: string }>;
};

// POST /api/loyalty/customers/[id]/points
// body: { type: 'award', reason, amount?, note? } or { type: 'redeem', amount, note? }
export async function POST(request: Request, { params }: RouteContext) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const adminUserId = getAdminUserIdFromSession(session);
    const note = typeof body.note === 'string' ? body.note : null;

    if (body.type === 'award') {
      if (!isPointsReason(body.reason)) {
        return NextResponse.json({ error: 'reason is required' }, { status: 400 });
      }
      const amount = body.amount === undefined || body.amount === '' ? undefined : parsePositiveInteger(body.amount);
      if (amount === null) {
        return NextResponse.json({ error: 'amount must be a positive integer' }, { status: 400 });
      }
      const baseAmount = body.baseAmount === undefined || body.baseAmount === '' ? undefined : parsePositiveInteger(body.baseAmount);
      if (baseAmount === null) {
        return NextResponse.json({ error: 'baseAmount must be a positive integer' }, { status: 400 });
      }
      const entry = await awardPoints(
        id,
        { reason: body.reason as PointsReasonValue, amount, baseAmount, note },
        adminUserId
      );
      return NextResponse.json(entry, { status: 201 });
    }

    if (body.type === 'redeem') {
      const amount = parsePositiveInteger(body.amount);
      if (amount === null) {
        return NextResponse.json({ error: 'amount must be a positive integer' }, { status: 400 });
      }
      const entry = await redeemPoints(id, { amount, note }, adminUserId);
      return NextResponse.json(entry, { status: 201 });
    }

    return NextResponse.json({ error: "type must be 'award' or 'redeem'" }, { status: 400 });
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to update points');
  }
}
