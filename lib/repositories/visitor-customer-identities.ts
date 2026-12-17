import 'server-only';
import { prisma } from '@jssprz/ludo2go-database';
import { Prisma } from '@prisma/client';
import type { VisitorCustomerIdentity } from '../inventory-active-carts';

export async function getVisitorCustomerIdentities(
  visitorIds: string[]
): Promise<Map<string, VisitorCustomerIdentity>> {
  const identities = new Map<string, VisitorCustomerIdentity>();
  if (visitorIds.length === 0) return identities;

  const rows = await prisma.$queryRaw<Array<{ visitorId: string; customerId: string; identifiedCount: number }>>(
    Prisma.sql`SELECT s."visitorId", min(e."customerId") AS "customerId",
      count(DISTINCT e."customerId")::int AS "identifiedCount"
    FROM "Session" s JOIN "Event" e ON e."sessionId" = s."id"
    WHERE e."customerId" IS NOT NULL AND s."visitorId" IN (${Prisma.join(visitorIds)})
    GROUP BY s."visitorId"`
  );
  for (const row of rows) {
    identities.set(row.visitorId, { customerId: row.customerId, identifiedCount: row.identifiedCount });
  }
  return identities;
}
