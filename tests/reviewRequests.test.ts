// @vitest-environment node
import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const mocks = vi.hoisted(() => ({
  findRequests: vi.fn(), updateRequest: vi.fn(), findReviews: vi.fn(), send: vi.fn(),
}));
vi.mock('@jssprz/ludo2go-database', () => ({ prisma: {
  reviewRequest: { findMany: mocks.findRequests, update: mocks.updateRequest },
  review: { findMany: mocks.findReviews },
} }));
vi.mock('../lib/order-engagement-email', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../lib/order-engagement-email')>()),
  sendOrderEngagementEmail: mocks.send,
}));

import { processDueReviewRequests, scheduleReviewRequest } from '../lib/review-requests';

const now = new Date('2026-12-09T13:00:00Z');
const line = (quantity: number, id: string, sku: string, name: string, cancelled = 0) => ({
  quantity,
  cancellations: cancelled ? [{ quantity: cancelled }] : [],
  variant: { id, sku, product: { name, slug: name.toLowerCase() } },
});
const dueRequest = (lines: ReturnType<typeof line>[], status = 'delivered') => ({
  id: 'request-1',
  order: {
    id: 'order-1',
    status,
    customerId: 'customer-1',
    customer: { email: 'customer@example.com', firstName: 'Ana' },
    items: lines,
  },
});
const withMedia = (item: ReturnType<typeof line>, thumbUrl: string) => ({
  ...item,
  variant: { ...item.variant, mediaLinks: [{ role: 'primary', sort: 0, media: { url: thumbUrl.replace('-thumb', ''), thumbUrl } }] },
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.updateRequest.mockResolvedValue({});
  mocks.send.mockResolvedValue('provider-1');
});

test('emails only the products the customer has not reviewed and records the send', async () => {
  mocks.findRequests.mockResolvedValue([dueRequest([
    line(1, 'variant-1', 'SKU-1', 'Catan'),
    line(1, 'variant-2', 'SKU-2', 'Azul'),
  ])]);
  mocks.findReviews.mockResolvedValue([{ customerId: 'customer-1', variantId: 'variant-1' }]);
  mocks.findRequests.mockResolvedValue([dueRequest([
    line(1, 'variant-1', 'SKU-1', 'Catan'),
    withMedia(line(1, 'variant-2', 'SKU-2', 'Azul'), 'https://cdn.example.com/azul-thumb.webp'),
  ])]);

  expect(await processDueReviewRequests(now)).toEqual({ sent: 1, cancelled: 0, failed: 0 });
  expect(mocks.findRequests.mock.calls[0][0].where).toEqual({ status: { in: ['pending', 'failed'] }, scheduledAt: { lte: now } });
  expect(mocks.findReviews).toHaveBeenCalledWith({
    where: { customerId: { in: ['customer-1'] }, variantId: { in: ['variant-1', 'variant-2'] } },
    select: { customerId: true, variantId: true },
  });
  expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({
    kind: 'product_review_request',
    order: { id: 'order-1', customerId: 'customer-1', email: 'customer@example.com' },
    items: [expect.objectContaining({ variantId: 'variant-2', name: 'Azul', imageUrl: 'https://cdn.example.com/azul-thumb.webp' })],
  }));
  expect(mocks.updateRequest).toHaveBeenCalledExactlyOnceWith({
    where: { id: 'request-1' },
    data: { status: 'sent', sentAt: expect.any(Date), providerMessageId: 'provider-1', lastError: null, attemptCount: { increment: 1 } },
  });
});

test('cancels the request without sending when every product was already reviewed', async () => {
  mocks.findRequests.mockResolvedValue([dueRequest([
    line(1, 'variant-1', 'SKU-1', 'Catan', 1),
    line(2, 'variant-2', 'SKU-2', 'Azul'),
  ])]);
  mocks.findReviews.mockResolvedValue([{ customerId: 'customer-1', variantId: 'variant-2' }]);

  expect(await processDueReviewRequests(now)).toEqual({ sent: 0, cancelled: 1, failed: 0 });
  expect(mocks.send).not.toHaveBeenCalled();
  expect(mocks.updateRequest).toHaveBeenCalledExactlyOnceWith({ where: { id: 'request-1' }, data: { status: 'cancelled' } });
});

test('marks the request failed without sentAt when the provider rejects the email', async () => {
  mocks.findRequests.mockResolvedValue([dueRequest([line(1, 'variant-1', 'SKU-1', 'Catan')])]);
  mocks.findReviews.mockResolvedValue([]);
  mocks.send.mockRejectedValue(new Error('customer@example.com rejected'));
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    expect(await processDueReviewRequests(now)).toEqual({ sent: 0, cancelled: 0, failed: 1 });
    const data = mocks.updateRequest.mock.calls[0][0].data;
    expect(data).toMatchObject({ status: 'failed', lastError: 'No se pudo enviar el correo.' });
    expect(data).not.toHaveProperty('sentAt');
  } finally {
    log.mockRestore();
  }
});

test('cancels requests for customers whose email is a placeholder without sending', async () => {
  const request = dueRequest([line(1, 'variant-1', 'SKU-1', 'Catan')]);
  request.order.customer.email = 'Cliente@sin-email.invalid';
  mocks.findRequests.mockResolvedValue([request]);

  expect(await processDueReviewRequests(now)).toEqual({ sent: 0, cancelled: 1, failed: 0 });
  expect(mocks.send).not.toHaveBeenCalled();
  expect(mocks.updateRequest).toHaveBeenCalledExactlyOnceWith({ where: { id: 'request-1' }, data: { status: 'cancelled' } });
});

test('does not schedule a review request for a placeholder email', async () => {
  const tx = {
    order: { findUnique: vi.fn().mockResolvedValue({ customer: { email: 'x@sin-email.invalid' } }) },
    reviewRequest: { findFirst: vi.fn(), create: vi.fn() },
  };
  await scheduleReviewRequest(tx as never, 'order-1', now);
  expect(tx.reviewRequest.create).not.toHaveBeenCalled();
});
