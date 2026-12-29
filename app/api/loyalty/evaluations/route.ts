import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import {
  calculateMembershipThresholds,
  evaluateCustomerMemberships,
  listCurrentThresholds,
  listMembershipEvaluations,
  MembershipJobError,
} from '@/lib/loyalty-membership';
import { loyaltyErrorResponse } from '@/lib/loyalty-http';

// GET /api/loyalty/evaluations
export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [thresholds, evaluations] = await Promise.all([listCurrentThresholds(), listMembershipEvaluations()]);
    return NextResponse.json({ thresholds, evaluations });
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to fetch membership evaluations');
  }
}

// POST /api/loyalty/evaluations  { action: 'calculate' | 'evaluate' }
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const now = new Date();
    if (body.action === 'calculate') {
      const result = await calculateMembershipThresholds(now);
      return NextResponse.json(result, { status: 201 });
    }
    if (body.action === 'evaluate') {
      return NextResponse.json(await evaluateCustomerMemberships(now));
    }
    return NextResponse.json({ error: "action must be 'calculate' or 'evaluate'" }, { status: 400 });
  } catch (error) {
    if (error instanceof MembershipJobError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    return loyaltyErrorResponse(error, 'Failed to run membership evaluation');
  }
}
