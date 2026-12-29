import { NextResponse } from 'next/server';
import { evaluateCustomerMemberships, MembershipJobError } from '@/lib/loyalty-membership';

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
    const result = await evaluateCustomerMemberships(new Date());
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    if (error instanceof MembershipJobError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error('Membership evaluation job failed:', error);
    return NextResponse.json({ error: 'Membership evaluation job failed.' }, { status: 500 });
  }
}
