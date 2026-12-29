import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { listMembershipTiers, createMembershipTier, type MembershipTierInput } from '@/lib/loyalty';
import { loyaltyErrorResponse, parseMembershipTierFields } from '@/lib/loyalty-http';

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
    const parsed = parseMembershipTierFields(body, 'create');
    if ('error' in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const tier = await createMembershipTier({
      benefits: [],
      icon: null,
      color: null,
      percentileThreshold: null,
      minimumPoints: 0,
      validityDays: null,
      isDefault: false,
      isActive: true,
      ...parsed.data,
    } as MembershipTierInput);
    return NextResponse.json(tier, { status: 201 });
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to create membership tier');
  }
}
