import { NextResponse } from 'next/server';
import type { MembershipTierInput } from './loyalty';
import { LoyaltyError } from './loyalty';
import { parseNonNegativeInteger, parsePositiveInteger } from './loyalty-rules';

export function loyaltyErrorResponse(error: unknown, fallbackMessage: string) {
  if (error instanceof LoyaltyError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error(fallbackMessage, error);
  return NextResponse.json({ error: fallbackMessage }, { status: 500 });
}

// Returns null when the value is not an array of strings.
export function parseBenefits(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
}

type TierFieldsResult = { data: Partial<MembershipTierInput> } | { error: string };

// Validates the tier fields. In create mode the required fields must be present; in update mode only the sent fields are checked.
export function parseMembershipTierFields(body: Record<string, unknown>, mode: 'create' | 'update'): TierFieldsResult {
  const data: Partial<MembershipTierInput> = {};
  const has = (key: string) => body[key] !== undefined;
  const required = mode === 'create';

  if (required || has('code')) {
    if (typeof body.code !== 'string' || !body.code.trim()) return { error: 'code must be a non-empty string' };
    data.code = body.code.trim();
  }
  if (required || has('name')) {
    if (typeof body.name !== 'string' || !body.name.trim()) return { error: 'name must be a non-empty string' };
    data.name = body.name.trim();
  }
  if (required || has('rank')) {
    const rank = parsePositiveInteger(body.rank);
    if (rank === null) return { error: 'rank must be a positive integer' };
    data.rank = rank;
  }
  if (has('benefits')) {
    const benefits = parseBenefits(body.benefits);
    if (!benefits) return { error: 'benefits must be an array of strings' };
    data.benefits = benefits;
  }
  if (has('minimumPoints')) {
    const minimumPoints = parseNonNegativeInteger(body.minimumPoints);
    if (minimumPoints === null) return { error: 'minimumPoints must be a non-negative integer' };
    data.minimumPoints = minimumPoints;
  }
  if (has('percentileThreshold')) {
    if (body.percentileThreshold === null) {
      data.percentileThreshold = null;
    } else {
      const percentile = parseNonNegativeInteger(body.percentileThreshold);
      if (percentile === null || percentile > 100) {
        return { error: 'percentileThreshold must be an integer between 0 and 100, or null' };
      }
      data.percentileThreshold = percentile;
    }
  }
  if (has('validityDays')) {
    if (body.validityDays === null) {
      data.validityDays = null;
    } else {
      const validityDays = parsePositiveInteger(body.validityDays);
      if (validityDays === null) return { error: 'validityDays must be a positive integer, or null for no expiry' };
      data.validityDays = validityDays;
    }
  }
  if (has('isDefault')) {
    if (typeof body.isDefault !== 'boolean') return { error: 'isDefault must be a boolean' };
    data.isDefault = body.isDefault;
  }
  if (has('isActive')) {
    if (typeof body.isActive !== 'boolean') return { error: 'isActive must be a boolean' };
    data.isActive = body.isActive;
  }

  return { data };
}

