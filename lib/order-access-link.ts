import 'server-only';
import { createHash, randomBytes } from 'node:crypto';
import { prisma } from '@jssprz/ludo2go-database';

const ORDER_ACCESS_TTL_MS = 90 * 24 * 60 * 60 * 1000;

/** Stores only a hash of the secret; the returned URL is the only place the secret exists. */
export async function createOrderAccessLink(order: { id: string; customerId: string; email: string }) {
  const token = randomBytes(32).toString('hex');
  const hash = createHash('sha256').update(token).digest('hex');
  const url = new URL(`/api/orders/${order.id}/access`, 'https://jobys.cl');
  url.searchParams.set('token', token);
  const record = await prisma.emailVerificationToken.create({
    data: {
      token: `order_access_${order.id}_${hash}`,
      customerId: order.customerId,
      email: order.email,
      expiresAt: new Date(Date.now() + ORDER_ACCESS_TTL_MS),
      used: false,
    },
    select: { id: true },
  });
  return { url: url.toString(), tokenId: record.id };
}

export async function revokeOrderAccessToken(tokenId: string): Promise<void> {
  try {
    await prisma.emailVerificationToken.update({
      where: { id: tokenId },
      data: { used: true, usedAt: new Date() },
    });
  } catch {
    console.error('Failed to revoke the new order email access token.');
  }
}
