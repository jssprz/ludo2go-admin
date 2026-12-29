import { NextResponse } from 'next/server';
import { backfillPoints } from '@/lib/loyalty-backfill';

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
    const result = await backfillPoints({ dryRun: false });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    console.error('Points award job failed:', error);
    return NextResponse.json({ error: 'Points award job failed.' }, { status: 500 });
  }
}
