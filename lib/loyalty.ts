import 'server-only';

import { prisma } from '@jssprz/ludo2go-database';
import { Prisma, PointsReason } from '@prisma/client';
import { buildCreateAuditFields, buildUpdateAuditFields } from './admin-audit';
import { getQualifyingPoints } from './loyalty-membership';
import {
  calculateRulePoints,
  isAutomaticPointsReason,
  isMembershipActive,
  resolvePointsRule,
  validateRedemption,
  validateRuleCalculation,
  type PointsCalculationValue,
  type PointsReasonValue,
} from './loyalty-rules';

export class LoyaltyError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409
  ) {
    super(message);
    this.name = 'LoyaltyError';
  }
}

function rethrowPrismaError(error: unknown, conflictMessage: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === 'P2002') throw new LoyaltyError(conflictMessage, 409);
    if (error.code === 'P2025' || error.code === 'P2003') throw new LoyaltyError('Referenced record not found', 404);
  }
  throw error;
}

export type MembershipTierInput = {
  code: string;
  name: string;
  icon: string | null;
  color: string | null;
  benefits: string[];
  rank: number;
  percentileThreshold: number | null;
  minimumPoints: number;
  validityDays: number | null;
  isDefault: boolean;
  isActive: boolean;
};

export function listMembershipTiers() {
  return prisma.membershipTier.findMany({
    orderBy: { rank: 'asc' },
    include: {
      _count: { select: { memberships: true, pointsRules: true } },
      thresholds: {
        where: { validUntil: null },
        take: 1,
        select: {
          percentileThreshold: true,
          percentilePoints: true,
          minimumPoints: true,
          requiredPoints: true,
          validFrom: true,
        },
      },
    },
  });
}

// Only one tier can be the default, so the flag is cleared on the others inside the same transaction.
async function saveMembershipTier(id: string | null, input: Partial<MembershipTierInput>) {
  try {
    return await prisma.$transaction(async (tx) => {
      if (input.isDefault) {
        await tx.membershipTier.updateMany({
          where: { isDefault: true, ...(id ? { id: { not: id } } : {}) },
          data: { isDefault: false },
        });
      }
      return id
        ? tx.membershipTier.update({ where: { id }, data: input })
        : tx.membershipTier.create({ data: input as MembershipTierInput });
    });
  } catch (error) {
    rethrowPrismaError(error, 'A tier with this code or rank already exists');
  }
}

export async function createMembershipTier(input: MembershipTierInput) {
  return saveMembershipTier(null, input);
}

export async function updateMembershipTier(id: string, input: Partial<MembershipTierInput>) {
  return saveMembershipTier(id, input);
}

export async function deleteMembershipTier(id: string) {
  const tier = await prisma.membershipTier.findUnique({
    where: { id },
    include: { _count: { select: { memberships: true, pointsRules: true, thresholds: true } } },
  });
  if (!tier) throw new LoyaltyError('Tier not found', 404);
  if (tier._count.memberships > 0 || tier._count.pointsRules > 0 || tier._count.thresholds > 0) {
    throw new LoyaltyError('Tier is used by memberships, points rules or thresholds; remove those first', 409);
  }
  await prisma.membershipTier.delete({ where: { id } });
}

export function listPointsRules() {
  return prisma.pointsRule.findMany({
    orderBy: [{ reason: 'asc' }, { membershipTierId: 'asc' }],
    include: { membershipTier: { select: { id: true, name: true, code: true } } },
  });
}

export type PointsRuleInput = {
  reason: PointsReasonValue;
  points: number;
  calculation: PointsCalculationValue;
  amountStep: number | null;
  membershipTierId: string | null;
  isActive: boolean;
};

// Creates or updates the rule for (reason, tier). A null tier is the global rule.
export async function upsertPointsRule(input: PointsRuleInput, adminUserId: string | null) {
  if (!isAutomaticPointsReason(input.reason)) {
    throw new LoyaltyError('Points rules can only be set for automatic reasons', 400);
  }
  const calculationError = validateRuleCalculation(input.calculation, input.amountStep);
  if (calculationError) throw new LoyaltyError(calculationError, 400);

  const calculationFields = {
    calculation: input.calculation,
    amountStep: input.calculation === 'per_amount' ? input.amountStep : null,
  };
  const existing = await prisma.pointsRule.findFirst({
    where: { reason: input.reason as PointsReason, membershipTierId: input.membershipTierId },
  });
  try {
    if (existing) {
      return await prisma.pointsRule.update({
        where: { id: existing.id },
        data: {
          points: input.points,
          isActive: input.isActive,
          ...calculationFields,
          ...buildUpdateAuditFields(adminUserId),
        },
      });
    }
    return await prisma.pointsRule.create({
      data: {
        reason: input.reason as PointsReason,
        points: input.points,
        isActive: input.isActive,
        membershipTierId: input.membershipTierId,
        ...calculationFields,
        ...buildCreateAuditFields(adminUserId),
      },
    });
  } catch (error) {
    rethrowPrismaError(error, 'A points rule for this reason and tier already exists');
  }
}

export async function deletePointsRule(id: string) {
  try {
    await prisma.pointsRule.delete({ where: { id } });
  } catch (error) {
    rethrowPrismaError(error, 'Points rule is in use');
  }
}

async function lockCustomer(tx: Prisma.TransactionClient, customerId: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT "id" FROM "Customer" WHERE "id" = ${customerId} FOR UPDATE`;
  if (rows.length === 0) throw new LoyaltyError('Customer not found', 404);
}

async function getBalance(tx: Prisma.TransactionClient, customerId: string) {
  const result = await tx.pointsLedger.aggregate({
    where: { customerId },
    _sum: { amount: true },
  });
  return result._sum.amount ?? 0;
}

async function getActiveTierId(customerId: string, now: Date) {
  const memberships = await prisma.membership.findMany({
    where: { customerId, active: true },
    orderBy: { startsAt: 'desc' },
  });
  return memberships.find((membership) => isMembershipActive(membership, now))?.membershipTierId ?? null;
}

export async function getCustomerLoyalty(customerId: string) {
  const customer = await prisma.customer.findUnique({
    where: { id: customerId },
    select: { id: true, email: true, firstName: true, lastName: true },
  });
  if (!customer) throw new LoyaltyError('Customer not found', 404);

  const now = new Date();
  const [memberships, ledger, balance, qualifyingPoints] = await Promise.all([
    prisma.membership.findMany({
      where: { customerId },
      orderBy: { startsAt: 'desc' },
      take: 20,
      include: { tier: { select: { id: true, name: true, code: true } } },
    }),
    prisma.pointsLedger.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      take: 50,
    }),
    prisma.pointsLedger.aggregate({ where: { customerId }, _sum: { amount: true } }),
    getQualifyingPoints(customerId, now),
  ]);

  return {
    customer,
    balance: balance._sum.amount ?? 0,
    qualifyingPoints,
    activeMembership: memberships.find((membership) => isMembershipActive(membership, now)) ?? null,
    memberships,
    ledger,
  };
}

export type MembershipAssignmentInput = {
  tierId: string | null; // null ends the current membership
  startsAt?: Date;
  endsAt?: Date | null;
};

// Replaces any active membership. Passing a null tier only ends the current one.
export async function assignMembership(customerId: string, input: MembershipAssignmentInput) {
  const now = new Date();
  const startsAt = input.startsAt ?? now;
  if (input.endsAt && input.endsAt <= startsAt) {
    throw new LoyaltyError('endsAt must be after startsAt', 400);
  }

  return prisma.$transaction(async (tx) => {
    await lockCustomer(tx, customerId);
    await tx.membership.updateMany({
      where: { customerId, active: true },
      data: { active: false },
    });
    if (input.tierId === null) return null;

    const tier = await tx.membershipTier.findUnique({ where: { id: input.tierId } });
    if (!tier) throw new LoyaltyError('Tier not found', 404);

    const threshold = await tx.membershipTierThreshold.findFirst({
      where: { membershipTierId: input.tierId, validUntil: null },
      select: { id: true },
    });
    return tx.membership.create({
      data: {
        customerId,
        membershipTierId: input.tierId,
        tierThresholdId: threshold?.id ?? null,
        startsAt,
        endsAt: input.endsAt ?? null,
        active: true,
        assignmentReason: 'manual_assignment',
      },
    });
  });
}

export type AwardPointsInput = {
  reason: PointsReasonValue;
  amount?: number; // Required for manual awards; overrides the rule for automatic reasons.
  baseAmount?: number; // Purchase value used by per-amount rules when no amount is given.
  note?: string | null;
  socialPostId?: string | null;
};

// Awards points for an automatic reason using the customer's rule when no amount is given.
export async function awardPoints(customerId: string, input: AwardPointsInput, adminUserId: string | null) {
  if (input.reason === 'redemption') {
    throw new LoyaltyError('Use the redemption endpoint to spend points', 400);
  }

  let amount = input.amount;
  if (amount === undefined) {
    if (!isAutomaticPointsReason(input.reason)) {
      throw new LoyaltyError('amount is required for manual adjustments', 400);
    }
    const now = new Date();
    const [tierId, rules] = await Promise.all([
      getActiveTierId(customerId, now),
      prisma.pointsRule.findMany({ where: { reason: input.reason as PointsReason, isActive: true } }),
    ]);
    const rule = resolvePointsRule(rules, input.reason, tierId);
    if (!rule) throw new LoyaltyError('No active points rule applies to this customer; provide an amount', 400);
    amount = calculateRulePoints(rule, input.baseAmount) ?? undefined;
    if (amount === undefined) {
      throw new LoyaltyError('baseAmount is required for per-amount rules', 400);
    }
  }

  if (!Number.isInteger(amount) || amount <= 0) {
    throw new LoyaltyError('Awarded points must be a positive integer', 400);
  }

  const customer = await prisma.customer.findUnique({ where: { id: customerId }, select: { id: true } });
  if (!customer) throw new LoyaltyError('Customer not found', 404);

  return prisma.pointsLedger.create({
    data: {
      customerId,
      amount,
      reason: input.reason as PointsReason,
      note: input.note?.trim() || null,
      socialPostId: input.socialPostId ?? null,
      createdByAdminUserId: adminUserId,
    },
  });
}

// Spends points inside a transaction that locks the customer row, so concurrent redemptions cannot overdraw.
export async function redeemPoints(
  customerId: string,
  input: { amount: number; note?: string | null },
  adminUserId: string | null
) {
  return prisma.$transaction(async (tx) => {
    await lockCustomer(tx, customerId);
    const balance = await getBalance(tx, customerId);
    const error = validateRedemption(balance, input.amount);
    if (error) throw new LoyaltyError(error, 400);

    return tx.pointsLedger.create({
      data: {
        customerId,
        amount: -input.amount,
        reason: 'redemption',
        note: input.note?.trim() || null,
        createdByAdminUserId: adminUserId,
      },
    });
  });
}
