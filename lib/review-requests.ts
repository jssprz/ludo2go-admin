import 'server-only';

import { prisma } from '@jssprz/ludo2go-database';
import type { Prisma } from '@prisma/client';
import { isPlaceholderCustomerEmail } from './customer-email-address';
import { activeOrderItems, IMAGE_MEDIA_LINKS, sendOrderEngagementEmail, type OrderEngagementItem } from './order-engagement-email';

export const REVIEW_REQUEST_DELAY_MS = 7 * 24 * 60 * 60 * 1000;

/** Queues a review request for a newly delivered order, unless one is already pending or sent. */
export async function scheduleReviewRequest(tx: Prisma.TransactionClient, orderId: string, deliveredAt: Date): Promise<void> {
  const order = await tx.order.findUnique({
    where: { id: orderId },
    select: { customer: { select: { email: true } } },
  });
  if (isPlaceholderCustomerEmail(order?.customer?.email)) return;
  const existing = await tx.reviewRequest.findFirst({
    where: { orderId, status: { in: ['pending', 'sent'] } },
    select: { id: true },
  });
  if (existing) return;
  await tx.reviewRequest.create({
    data: { orderId, scheduledAt: new Date(deliveredAt.getTime() + REVIEW_REQUEST_DELAY_MS) },
  });
}

export type ReviewRequestRunResult = { sent: number; cancelled: number; failed: number };

/**
 * Sends the product review email for every pending request whose scheduledAt has passed.
 * Products the customer already reviewed are omitted; requests with nothing left are cancelled.
 */
export async function processDueReviewRequests(now: Date = new Date()): Promise<ReviewRequestRunResult> {
  const due = await prisma.reviewRequest.findMany({
    where: { status: { in: ['pending', 'failed'] }, scheduledAt: { lte: now } },
    orderBy: { scheduledAt: 'asc' },
    select: {
      id: true,
      order: {
        select: {
          id: true,
          status: true,
          customerId: true,
          customer: { select: { email: true, firstName: true } },
          items: {
            select: {
              quantity: true,
              cancellations: { select: { quantity: true } },
              variant: {
                select: {
                  id: true,
                  sku: true,
                  mediaLinks: IMAGE_MEDIA_LINKS,
                  product: { select: { name: true, slug: true, mediaLinks: IMAGE_MEDIA_LINKS } },
                },
              },
            },
          },
        },
      },
    },
  });

  const result: ReviewRequestRunResult = { sent: 0, cancelled: 0, failed: 0 };
  for (const request of due) {
    const { order } = request;
    const email = order.customer?.email?.trim();
    if (order.status !== 'delivered' || isPlaceholderCustomerEmail(email)) {
      await setStatus(request.id, { status: 'cancelled' });
      result.cancelled++;
      continue;
    }

    const candidates = activeOrderItems(order.items);
    const reviewed = candidates.length
      ? await prisma.review.findMany({
        where: { customerId: order.customerId, variantId: { in: candidates.map((item) => item.variantId) } },
        select: { variantId: true },
      })
      : [];
    const reviewedIds = new Set(reviewed.map((review) => review.variantId));
    const items: OrderEngagementItem[] = candidates.filter((item) => !reviewedIds.has(item.variantId));
    if (!items.length) {
      await setStatus(request.id, { status: 'cancelled' });
      result.cancelled++;
      continue;
    }

    if (!email) {
      await setStatus(request.id, { status: 'failed', lastError: 'El cliente no tiene un correo electrónico registrado.' });
      result.failed++;
      continue;
    }

    try {
      const providerMessageId = await sendOrderEngagementEmail({
        kind: 'product_review_request',
        order: { id: order.id, customerId: order.customerId, email },
        firstName: order.customer.firstName,
        items,
      });
      await setStatus(request.id, { status: 'sent', sentAt: new Date(), providerMessageId, lastError: null, attemptCount: { increment: 1 } });
      result.sent++;
    } catch {
      // Provider errors can include customer contact details, so only a generic reason is stored.
      console.error(`Review request ${request.id} failed.`);
      await setStatus(request.id, { status: 'failed', lastError: 'No se pudo enviar el correo.', attemptCount: { increment: 1 } });
      result.failed++;
    }
  }
  return result;
}

function setStatus(id: string, data: Prisma.ReviewRequestUncheckedUpdateInput) {
  return prisma.reviewRequest.update({ where: { id }, data });
}
