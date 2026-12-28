import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { listMembershipTiers, createMembershipTier } from '@/lib/loyalty';
import { loyaltyErrorResponse, parseBenefits } from '@/lib/loyalty-http';

// GET /api/loyalty/tiers
export async function GET() {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    return NextResponse.json(await listMembershipTiers());
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to fetch membership tiers');
  }
}

// POST /api/loyalty/tiers
export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    const benefits = body.benefits === undefined ? [] : parseBenefits(body.benefits);

    if (!code || !name) {
      return NextResponse.json({ error: 'code and name are required' }, { status: 400 });
    }
    if (!benefits) {
      return NextResponse.json({ error: 'benefits must be an array of strings' }, { status: 400 });
    }

    const tier = await createMembershipTier({ code, name, benefits });
    return NextResponse.json(tier, { status: 201 });
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to create membership tier');
  }
}
