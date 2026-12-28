import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { updateMembershipTier, deleteMembershipTier } from '@/lib/loyalty';
import { loyaltyErrorResponse, parseBenefits } from '@/lib/loyalty-http';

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
    const data: { code?: string; name?: string; benefits?: string[] } = {};

    if (body.code !== undefined) {
      if (typeof body.code !== 'string' || !body.code.trim()) {
        return NextResponse.json({ error: 'code must be a non-empty string' }, { status: 400 });
      }
      data.code = body.code.trim();
    }
    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !body.name.trim()) {
        return NextResponse.json({ error: 'name must be a non-empty string' }, { status: 400 });
      }
      data.name = body.name.trim();
    }
    if (body.benefits !== undefined) {
      const benefits = parseBenefits(body.benefits);
      if (!benefits) {
        return NextResponse.json({ error: 'benefits must be an array of strings' }, { status: 400 });
      }
      data.benefits = benefits;
    }

    return NextResponse.json(await updateMembershipTier(id, data));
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
