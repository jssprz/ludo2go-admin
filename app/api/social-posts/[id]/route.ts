import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { getAdminUserIdFromSession } from '@/lib/admin-audit';
import { isSocialPostStatus, moderateSocialPost } from '@/lib/social-posts';
import { loyaltyErrorResponse } from '@/lib/loyalty-http';

type RouteContext = {
  params: Promise<{ id: string }>;
};

// PATCH /api/social-posts/[id]
// body: { status: 'pending' | 'approved' | 'rejected', note?: string }
export async function PATCH(request: Request, { params }: RouteContext) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { id } = await params;
    const body = await request.json();
    if (!isSocialPostStatus(body.status)) {
      return NextResponse.json({ error: 'status must be pending, approved or rejected' }, { status: 400 });
    }
    const note = typeof body.note === 'string' ? body.note : null;
    const post = await moderateSocialPost(id, { status: body.status, note }, getAdminUserIdFromSession(session));
    return NextResponse.json(post);
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to moderate social post');
  }
}
