import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { listSocialPosts, isSocialPostStatus } from '@/lib/social-posts';
import { loyaltyErrorResponse } from '@/lib/loyalty-http';

// GET /api/social-posts?status=pending|approved|rejected&page=1
export async function GET(request: Request) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const url = new URL(request.url);
  const statusParam = url.searchParams.get('status');
  if (statusParam !== null && !isSocialPostStatus(statusParam)) {
    return NextResponse.json({ error: 'status must be pending, approved or rejected' }, { status: 400 });
  }
  const page = Number(url.searchParams.get('page') ?? '1');

  try {
    const result = await listSocialPosts({
      status: isSocialPostStatus(statusParam) ? statusParam : undefined,
      page: Number.isInteger(page) && page > 0 ? page : 1,
    });
    return NextResponse.json(result);
  } catch (error) {
    return loyaltyErrorResponse(error, 'Failed to load social posts');
  }
}
