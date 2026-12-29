import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { updateMembershipTier, deleteMembershipTier } from '@/lib/loyalty';
import { loyaltyErrorResponse, parseMembershipTierFields } from '@/lib/loyalty-http';

type RouteContext = {
  params: Promise<{ id: string }>;
};

// PATCH /api/loyalty/tiers/[id]
export async function PATCH(request: Request, { params }: RouteContext) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    const parsed = parseMembershipTierFields(body, 'update');
    if ('error' in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    return NextResponse.json(await updateMembershipTier(id, parsed.data));
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to update membership tier');
  }
}

// DELETE /api/loyalty/tiers/[id]
export async function DELETE(_request: Request, { params }: RouteContext) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    await deleteMembershipTier(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to delete membership tier');
  }
}
