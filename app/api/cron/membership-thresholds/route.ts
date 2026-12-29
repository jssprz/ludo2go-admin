import { NextResponse } from 'next/server';
import { calculateMembershipThresholds, MembershipJobError } from '@/lib/loyalty-membership';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'Cron authentication is not configured.' }, { status: 503 });
  }
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  try {
    const result = await calculateMembershipThresholds(new Date());
    return NextResponse.json({
      ok: true,
      evaluationId: result.evaluationId,
      eligibleCustomerCount: result.eligibleCustomerCount,
    });
  } catch (error) {
    if (error instanceof MembershipJobError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error('Membership threshold job failed:', error);
    return NextResponse.json({ error: 'Membership threshold job failed.' }, { status: 500 });
  }
}
