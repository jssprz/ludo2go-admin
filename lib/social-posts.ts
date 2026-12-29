import 'server-only';

import { prisma } from '@jssprz/ludo2go-database';
import { awardPoints, LoyaltyError } from './loyalty';

export const SOCIAL_POST_STATUSES = ['pending', 'approved', 'rejected'] as const;
export type SocialPostStatus = (typeof SOCIAL_POST_STATUSES)[number];

export const SOCIAL_POST_PAGE_SIZE = 24;

export function isSocialPostStatus(value: unknown): value is SocialPostStatus {
  return typeof value === 'string' && (SOCIAL_POST_STATUSES as readonly string[]).includes(value);
}

export async function listSocialPosts(options: { status?: SocialPostStatus; page?: number }) {
  const page = Math.max(1, options.page ?? 1);
  const where = options.status ? { moderationStatus: options.status } : {};

  const [posts, total, counts] = await Promise.all([
    prisma.socialPost.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * SOCIAL_POST_PAGE_SIZE,
      take: SOCIAL_POST_PAGE_SIZE,
      include: {
        customer: { select: { id: true, email: true, firstName: true, lastName: true } },
        itemTags: {
          include: { product: { select: { id: true, name: true, slug: true } } },
        },
        moderatedByAdminUser: { select: { id: true, firstName: true, lastName: true, email: true } },
      },
    }),
    prisma.socialPost.count({ where }),
    prisma.socialPost.groupBy({ by: ['moderationStatus'], _count: { _all: true } }),
  ]);

  const countsByStatus: Record<SocialPostStatus | 'all', number> = { all: 0, pending: 0, approved: 0, rejected: 0 };
  for (const row of counts) {
    countsByStatus[row.moderationStatus] = row._count._all;
    countsByStatus.all += row._count._all;
  }

  return { posts, total, page, pageSize: SOCIAL_POST_PAGE_SIZE, counts: countsByStatus };
}

export type ModerateSocialPostInput = {
  status: SocialPostStatus;
  note?: string | null;
};

// Approving a post awards the social_post_approved points once. Points are awarded before the status
// changes, so a failed award (e.g. no active rule) leaves the post untouched.
export async function moderateSocialPost(id: string, input: ModerateSocialPostInput, adminUserId: string | null) {
  const post = await prisma.socialPost.findUnique({
    where: { id },
    select: { id: true, customerId: true, moderationStatus: true },
  });
  if (!post) throw new LoyaltyError('Social post not found', 404);

  const awarded = await prisma.pointsLedger.findFirst({
    where: { socialPostId: id, reason: 'social_post_approved' },
    select: { id: true },
  });

  if (input.status === 'approved' && !awarded) {
    await awardPoints(
      post.customerId,
      { reason: 'social_post_approved', note: `Social post ${id} approved`, socialPostId: id },
      adminUserId
    );
  }

  // Points cannot be clawed back from this module, so an awarded post cannot leave the approved state.
  if (awarded && input.status !== 'approved') {
    throw new LoyaltyError('Points were already awarded for this post; it must stay approved', 409);
  }

  return prisma.socialPost.update({
    where: { id },
    data: {
      moderationStatus: input.status,
      moderationNote: input.note?.trim() || null,
      moderatedAt: new Date(),
      moderatedByAdminUserId: adminUserId,
    },
  });
}
