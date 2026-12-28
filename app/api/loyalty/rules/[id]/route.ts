import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { deletePointsRule } from '@/lib/loyalty';
import { loyaltyErrorResponse } from '@/lib/loyalty-http';

type RouteContext = {
  params: Promise<{ id: string }>;
};

// DELETE /api/loyalty/rules/[id]
export async function DELETE(_request: Request, { params }: RouteContext) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    await deletePointsRule(id);
    return NextResponse.json({ success: true });
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to delete points rule');
  }
}
