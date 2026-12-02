import { NextResponse } from 'next/server';
import { processDueReviewRequests } from '@/lib/review-requests';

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
    const result = await processDueReviewRequests(new Date());
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error('Review request job failed:', error);
    return NextResponse.json({ error: 'Review request job failed.' }, { status: 500 });
  }
}
