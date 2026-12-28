import { NextResponse } from 'next/server';
import { LoyaltyError } from './loyalty';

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
