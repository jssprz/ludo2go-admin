import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getAdminUserIdFromSession } from '@/lib/admin-audit';
import { listPointsRules, upsertPointsRule } from '@/lib/loyalty';
import { loyaltyErrorResponse } from '@/lib/loyalty-http';
import { isAutomaticPointsReason, parseNonNegativeInteger, type PointsReasonValue } from '@/lib/loyalty-rules';

// GET /api/loyalty/rules
export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    return NextResponse.json(await listPointsRules());
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to fetch points rules');
  }
}

// POST /api/loyalty/rules creates or updates the rule for (reason, membershipTierId)
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const points = parseNonNegativeInteger(body.points);
    const membershipTierId = typeof body.membershipTierId === 'string' && body.membershipTierId
      ? body.membershipTierId
      : null;

    if (!isAutomaticPointsReason(body.reason)) {
      return NextResponse.json({ error: 'reason must be an automatic points reason' }, { status: 400 });
    }
    if (points === null) {
      return NextResponse.json({ error: 'points must be a non-negative integer' }, { status: 400 });
    }

    const rule = await upsertPointsRule(
      {
        reason: body.reason as PointsReasonValue,
        points,
        membershipTierId,
        isActive: typeof body.isActive === 'boolean' ? body.isActive : true,
      },
      getAdminUserIdFromSession(session)
    );
    return NextResponse.json(rule);
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to save points rule');
  }
}
