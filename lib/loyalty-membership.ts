import { prisma } from '@jssprz/ludo2go-database';
import { MembershipAssignmentReason, Prisma } from '@prisma/client';
import {
  computeMembershipEndsAt,
  computeTierThresholds,
  decideMembershipAction,
  qualifyingWindowStart,
  resolveQualifyingTier,
  type MembershipAction,
  type TierCandidate,
} from './loyalty-membership-rules';

export class MembershipJobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MembershipJobError';
  }
}

const ACTION_REASONS: Record<Exclude<MembershipAction, 'none'>, MembershipAssignmentReason> = {
  assign: 'automatic_promotion',
  promote: 'automatic_promotion',
  renew: 'automatic_renewal',
  downgrade: 'automatic_downgrade',
};

// Returns false when the customer no longer exists.
async function lockCustomer(tx: Prisma.TransactionClient, customerId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Customer" WHERE "id" = ${customerId} FOR UPDATE`;
  return rows.length > 0;
}

async function getQualifyingPointsByCustomer(since: Date) {
  const rows = await prisma.pointsLedger.groupBy({
    by: ['customerId'],
    where: { createdAt: { gte: since } },
    _sum: { amount: true },
  });
  return new Map(rows.map((row) => [row.customerId, row._sum.amount ?? 0]));
}

export async function getQualifyingPoints(customerId: string, now = new Date()) {
  const result = await prisma.pointsLedger.aggregate({
    where: { customerId, createdAt: { gte: qualifyingWindowStart(now) } },
    _sum: { amount: true },
  });
  return result._sum.amount ?? 0;
}

export function listCurrentThresholds() {
  return prisma.membershipTierThreshold.findMany({
    where: { validUntil: null },
    orderBy: { tier: { rank: 'asc' } },
    include: { tier: { select: { id: true, code: true, name: true, rank: true, isActive: true } } },
  });
}

export function listMembershipEvaluations(take = 10) {
  return prisma.membershipEvaluation.findMany({
    orderBy: { createdAt: 'desc' },
    take,
    include: {
      thresholds: {
        orderBy: { tier: { rank: 'asc' } },
        include: { tier: { select: { id: true, code: true, name: true, rank: true } } },
      },
    },
  });
}

// Stores a new evaluation with thresholds for every active tier. The previous thresholds are closed at `now`.
export async function calculateMembershipThresholds(now = new Date()) {
  const tiers = await prisma.membershipTier.findMany({
    where: { isActive: true },
    select: { id: true, percentileThreshold: true, minimumPoints: true },
  });
  if (tiers.length === 0) throw new MembershipJobError('No active membership tiers exist');

  const windowStartsAt = qualifyingWindowStart(now);
  const pointsByCustomer = await getQualifyingPointsByCustomer(windowStartsAt);
  const points = Array.from(pointsByCustomer.values());
  const thresholds = computeTierThresholds(tiers, points);
  const eligibleCustomerCount = points.filter((value) => value > 0).length;

  const evaluation = await prisma.$transaction(async (tx) => {
    const created = await tx.membershipEvaluation.create({
      data: { windowStartsAt, windowEndsAt: now, eligibleCustomerCount },
    });
    await tx.membershipTierThreshold.updateMany({
      where: { membershipTierId: { in: tiers.map((tier) => tier.id) }, validUntil: null },
      data: { validUntil: now },
    });
    await tx.membershipTierThreshold.createMany({
      data: thresholds.map((threshold) => ({
        evaluationId: created.id,
        membershipTierId: threshold.tierId,
        percentileThreshold: threshold.percentileThreshold,
        percentilePoints: threshold.percentilePoints,
        minimumPoints: threshold.minimumPoints,
        requiredPoints: threshold.requiredPoints,
        validFrom: now,
      })),
    });
    return created;
  });

  return { evaluationId: evaluation.id, eligibleCustomerCount, thresholds };
}

// Promotes customers who now qualify for a higher tier, and renews or downgrades expired memberships.
export async function evaluateCustomerMemberships(now = new Date()) {
  const thresholds = await prisma.membershipTierThreshold.findMany({
    where: { validUntil: null, tier: { isActive: true } },
    include: { tier: { select: { rank: true, isDefault: true, validityDays: true } } },
  });
  if (thresholds.length === 0) throw new MembershipJobError('Calculate membership thresholds before evaluating');
  if (!thresholds.some((threshold) => threshold.tier.isDefault)) {
    throw new MembershipJobError('Mark an active membership tier as default before evaluating');
  }

  const candidates: TierCandidate[] = thresholds.map((threshold) => ({
    tierId: threshold.membershipTierId,
    thresholdId: threshold.id,
    rank: threshold.tier.rank,
    requiredPoints: threshold.requiredPoints,
    validityDays: threshold.tier.validityDays,
    isDefault: threshold.tier.isDefault,
  }));

  const [pointsByCustomer, activeMemberships] = await Promise.all([
    getQualifyingPointsByCustomer(qualifyingWindowStart(now)),
    prisma.membership.findMany({ where: { active: true }, select: { customerId: true } }),
  ]);
  const customerIds = new Set<string>([
    ...Array.from(pointsByCustomer.keys()),
    ...activeMemberships.map((m) => m.customerId),
  ]);

  const actions: Record<MembershipAction, number> = { none: 0, assign: 0, promote: 0, renew: 0, downgrade: 0 };
  for (const customerId of Array.from(customerIds)) {
    const action = await evaluateCustomer(customerId, pointsByCustomer.get(customerId) ?? 0, candidates, now);
    actions[action]++;
  }
  return { customers: customerIds.size, actions };
}

async function evaluateCustomer(
  customerId: string,
  points: number,
  candidates: TierCandidate[],
  now: Date
): Promise<MembershipAction> {
  const target = resolveQualifyingTier(candidates, points);
  if (!target) return 'none';

  return prisma.$transaction(async (tx) => {
    if (!(await lockCustomer(tx, customerId))) return 'none';

    const current = await tx.membership.findFirst({
      where: { customerId, active: true },
      orderBy: { startsAt: 'desc' },
      include: { tier: { select: { rank: true } } },
    });
    const action = decideMembershipAction(
      current ? { tierRank: current.tier.rank, endsAt: current.endsAt } : null,
      target,
      now
    );
    if (action === 'none') return action;

    if (current) {
      const keepEndsAt = current.endsAt !== null && current.endsAt <= now;
      await tx.membership.update({
        where: { id: current.id },
        data: { active: false, endsAt: keepEndsAt ? current.endsAt : now },
      });
    }
    await tx.membership.create({
      data: {
        customerId,
        membershipTierId: target.tierId,
        tierThresholdId: target.thresholdId,
        startsAt: now,
        endsAt: computeMembershipEndsAt(now, target.validityDays),
        active: true,
        assignmentReason: ACTION_REASONS[action],
      },
    });
    return action;
  });
}

// One-time setup: gives the default tier to customers without any membership, then calculates thresholds and evaluates everyone.
export async function initializeMemberships(now = new Date()) {
  const defaultTier = await prisma.membershipTier.findFirst({
    where: { isDefault: true, isActive: true },
    select: { id: true, validityDays: true },
  });
  if (!defaultTier) throw new MembershipJobError('Mark an active membership tier as default before initializing');

  const customers = await prisma.customer.findMany({
    where: { memberships: { none: {} } },
    select: { id: true },
  });
  let assigned = 0;
  for (const { id } of customers) {
    const created = await prisma.$transaction(async (tx) => {
      if (!(await lockCustomer(tx, id))) return false;
      if ((await tx.membership.count({ where: { customerId: id } })) > 0) return false;
      await tx.membership.create({
        data: {
          customerId: id,
          membershipTierId: defaultTier.id,
          startsAt: now,
          endsAt: computeMembershipEndsAt(now, defaultTier.validityDays),
          active: true,
          assignmentReason: 'registration',
        },
      });
      return true;
    });
    if (created) assigned++;
  }

  const thresholds = await calculateMembershipThresholds(now);
  const evaluation = await evaluateCustomerMemberships(now);
  return { customersWithoutMembership: customers.length, assigned, thresholds, evaluation };
}
