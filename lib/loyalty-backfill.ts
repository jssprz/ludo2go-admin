import { prisma } from '@jssprz/ludo2go-database';
import { Prisma } from '@prisma/client';
import { calculateRulePoints, isMembershipActive, orderPointsBaseAmount, resolvePointsRule } from './loyalty-rules';

const BATCH_SIZE = 500;
// Reviews have no ledger relation, so the ledger note records the review id for idempotency.
const REVIEW_NOTE_PREFIX = 'Backfill review ';
// Votes are deduplicated by id in the note, like reviews. The author of the voted review earns the points.
const VOTE_NOTE_PREFIX = 'Backfill review vote ';

type PhaseCounts = { scanned: number; awarded: number; skipped: number; points: number };
type PointsRuleRow = Awaited<ReturnType<typeof loadRules>>[number];
type LedgerEntry = Prisma.PointsLedgerCreateManyInput;

export type CustomerAward = {
  customerId: string;
  email: string;
  name: string | null;
  points: number;
  entries: number;
};

export type PointsBackfillResult = {
  dryRun: boolean;
  orders: PhaseCounts;
  reviews: PhaseCounts;
  reviewVotes: PhaseCounts;
  socialPostsApproved: PhaseCounts;
  customersAwarded: number;
  awards: CustomerAward[];
};

type AwardTotals = Map<string, { points: number; entries: number }>;

function loadRules() {
  return prisma.pointsRule.findMany({
    where: {
      isActive: true,
      reason: { in: ['order_purchase', 'review_created', 'review_voted', 'social_post_approved'] },
    },
  });
}

// Returns the points for the rule that applies to the customer's tier, or null when nothing can be awarded.
function pointsFor(rules: PointsRuleRow[], reason: LedgerEntry['reason'], tierId: string | null, baseAmount?: number) {
  const rule = resolvePointsRule(rules, reason, tierId);
  const points = rule ? calculateRulePoints(rule, baseAmount) : null;
  return points && points > 0 ? points : null;
}

// Pages through candidates in id order, so the run stays bounded in memory.
async function runPhase<T extends { id: string }>(options: {
  dryRun: boolean;
  totals: AwardTotals;
  fetchBatch: (afterId: string | undefined) => Promise<T[]>;
  toEntry: (row: T, counts: PhaseCounts) => LedgerEntry | null;
}): Promise<PhaseCounts> {
  const counts: PhaseCounts = { scanned: 0, awarded: 0, skipped: 0, points: 0 };
  let lastId: string | undefined;

  for (;;) {
    const rows = await options.fetchBatch(lastId);
    if (rows.length === 0) break;
    lastId = rows[rows.length - 1].id;

    const entries: LedgerEntry[] = [];
    for (const row of rows) {
      counts.scanned++;
      const entry = options.toEntry(row, counts);
      if (!entry) {
        counts.skipped++;
        continue;
      }
      entries.push(entry);
      counts.awarded++;
      counts.points += entry.amount;
      const total = options.totals.get(entry.customerId) ?? { points: 0, entries: 0 };
      options.totals.set(entry.customerId, { points: total.points + entry.amount, entries: total.entries + 1 });
    }

    if (!options.dryRun && entries.length > 0) {
      await prisma.pointsLedger.createMany({ data: entries });
    }
  }

  return counts;
}

// Awards points for activity that has no points entry yet, so it can run repeatedly (see the points-awards cron).
// Tiers are resolved from each customer's current active membership, since past tiers are not stored. Per-amount rules only resolve for orders;
// reviews, votes and social posts have no base amount, so those rules are skipped unless they are fixed.
// Rerunning is safe: activity that already has an entry is excluded by each query, so each run only returns new awards.
export async function backfillPoints(options: { dryRun: boolean; now?: Date }): Promise<PointsBackfillResult> {
  const now = options.now ?? new Date();
  const [rules, memberships, existingReviewNotes, existingVoteNotes] = await Promise.all([
    loadRules(),
    prisma.membership.findMany({ where: { active: true }, orderBy: { startsAt: 'desc' } }),
    prisma.pointsLedger.findMany({
      where: { reason: 'review_created', note: { startsWith: REVIEW_NOTE_PREFIX } },
      select: { note: true },
    }),
    prisma.pointsLedger.findMany({
      where: { reason: 'review_voted', note: { startsWith: VOTE_NOTE_PREFIX } },
      select: { note: true },
    }),
  ]);

  const tierByCustomer = new Map<string, string>();
  for (const membership of memberships) {
    if (!tierByCustomer.has(membership.customerId) && isMembershipActive(membership, now)) {
      tierByCustomer.set(membership.customerId, membership.membershipTierId);
    }
  }
  const tierOf = (customerId: string) => tierByCustomer.get(customerId) ?? null;
  const backfilledReviewIds = existingReviewNotes.map((row) => row.note!.slice(REVIEW_NOTE_PREFIX.length));
  const backfilledVoteIds = existingVoteNotes.map((row) => row.note!.slice(VOTE_NOTE_PREFIX.length));
  const totals: AwardTotals = new Map();

  const orders = await runPhase({
    dryRun: options.dryRun,
    totals,
    fetchBatch: (afterId) =>
      prisma.order.findMany({
        where: {
          status: 'delivered',
          pointsLedger: { none: { reason: 'order_purchase' } },
          ...(afterId ? { id: { gt: afterId } } : {}),
        },
        select: { id: true, customerId: true, subtotal: true, promoDiscount: true },
        orderBy: { id: 'asc' },
        take: BATCH_SIZE,
      }),
    toEntry: (order) => {
      const points = pointsFor(rules, 'order_purchase', tierOf(order.customerId), orderPointsBaseAmount(order));
      return points
        ? { customerId: order.customerId, amount: points, reason: 'order_purchase', orderId: order.id, note: 'Backfill of past order' }
        : null;
    },
  });

  const reviews = await runPhase({
    dryRun: options.dryRun,
    totals,
    fetchBatch: (afterId) =>
      prisma.review.findMany({
        where: {
          id: { notIn: backfilledReviewIds, ...(afterId ? { gt: afterId } : {}) },
        },
        select: { id: true, customerId: true },
        orderBy: { id: 'asc' },
        take: BATCH_SIZE,
      }),
    toEntry: (review) => {
      const points = pointsFor(rules, 'review_created', tierOf(review.customerId));
      return points
        ? {
            customerId: review.customerId,
            amount: points,
            reason: 'review_created',
            note: `${REVIEW_NOTE_PREFIX}${review.id}`,
          }
        : null;
    },
  });

  const reviewVotes = await runPhase({
    dryRun: options.dryRun,
    totals,
    fetchBatch: (afterId) =>
      prisma.reviewVote.findMany({
        where: {
          value: 1,
          id: { notIn: backfilledVoteIds, ...(afterId ? { gt: afterId } : {}) },
        },
        select: { id: true, createdAt: true, review: { select: { customerId: true } } },
        orderBy: { id: 'asc' },
        take: BATCH_SIZE,
      }),
    toEntry: (vote) => {
      const authorId = vote.review.customerId;
      const points = pointsFor(rules, 'review_voted', tierOf(authorId));
      return points
        ? {
            customerId: authorId,
            amount: points,
            reason: 'review_voted',
            note: `${VOTE_NOTE_PREFIX}${vote.id}`,
            createdAt: vote.createdAt,
          }
        : null;
    },
  });

  const socialPostsApproved = await runPhase({
    dryRun: options.dryRun,
    totals,
    fetchBatch: (afterId) =>
      prisma.socialPost.findMany({
        where: {
          moderationStatus: 'approved',
          pointsLedgerEntries: { none: { reason: 'social_post_approved' } },
          ...(afterId ? { id: { gt: afterId } } : {}),
        },
        select: { id: true, customerId: true },
        orderBy: { id: 'asc' },
        take: BATCH_SIZE,
      }),
    toEntry: (post) => {
      const points = pointsFor(rules, 'social_post_approved', tierOf(post.customerId));
      return points
        ? { customerId: post.customerId, amount: points, reason: 'social_post_approved', socialPostId: post.id, note: 'Backfill of approved social post' }
        : null;
    },
  });

  const awards = await loadAwards(totals);

  return {
    dryRun: options.dryRun,
    orders,
    reviews,
    reviewVotes,
    socialPostsApproved,
    customersAwarded: awards.length,
    awards,
  };
}

// Joins the awarded totals with customer details, largest awards first.
async function loadAwards(totals: AwardTotals): Promise<CustomerAward[]> {
  const ids = Array.from(totals.keys());
  const customers: { id: string; email: string; firstName: string | null; lastName: string | null }[] = [];
  for (let i = 0; i < ids.length; i += BATCH_SIZE) {
    customers.push(
      ...(await prisma.customer.findMany({
        where: { id: { in: ids.slice(i, i + BATCH_SIZE) } },
        select: { id: true, email: true, firstName: true, lastName: true },
      }))
    );
  }
  const byId = new Map(customers.map((customer) => [customer.id, customer]));

  return ids
    .map((customerId) => {
      const customer = byId.get(customerId);
      const total = totals.get(customerId)!;
      const name = [customer?.firstName, customer?.lastName].filter(Boolean).join(' ') || null;
      return { customerId, email: customer?.email ?? '', name, points: total.points, entries: total.entries };
    })
    .sort((a, b) => b.points - a.points);
}
