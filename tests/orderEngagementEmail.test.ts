// @vitest-environment node
import { createHash } from 'node:crypto';
import { beforeEach, expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const mocks = vi.hoisted(() => ({
  auth: vi.fn(), order: vi.fn(), send: vi.fn(), template: vi.fn(), createToken: vi.fn(), revokeToken: vi.fn(),
}));
vi.mock('@/lib/auth', () => ({ auth: mocks.auth }));
vi.mock('@jssprz/ludo2go-database', () => ({ prisma: {
  order: { findUnique: mocks.order },
  emailTemplate: { findUnique: mocks.template },
  emailVerificationToken: { create: mocks.createToken, update: mocks.revokeToken },
} }));
vi.mock('resend', () => ({ Resend: class { emails = { send: mocks.send }; } }));

import { POST } from '../app/api/orders/[id]/customer-email/route';

const context = { params: Promise.resolve({ id: 'order-123456' }) };
const request = (kind: string, preview = false) => new Request(
  `http://localhost/api/orders/order-123456/customer-email${preview ? '?preview=true' : ''}`,
  { method: 'POST', body: JSON.stringify({ kind }) },
);
const variant = (sku: string, name: string, slug: string) => ({ sku, product: { name, slug } });
const order = (status: string) => ({
  id: 'order-123456',
  status,
  customerId: 'customer-1',
  customer: { email: 'customer@example.com', firstName: '<Ana>' },
  items: [
    { quantity: 1, cancellations: [], variant: variant('SKU-1', 'Catan & Co', 'catan') },
    { quantity: 1, cancellations: [], variant: variant('SKU-1', 'Catan & Co', 'catan') },
    { quantity: 2, cancellations: [{ quantity: 2 }], variant: variant('SKU-2', 'Cancelado', 'cancelado') },
    { quantity: 1, cancellations: [], variant: variant('SKU 3', 'Azul', 'azul') },
  ],
});
const stored = (htmlTemplate: string, textTemplate: string) => ({
  subjectTemplate: 'Hola{{#if firstName}} {{firstName}}{{/if}}',
  htmlTemplate, textTemplate, fromName: null, fromEmail: null, replyToEmail: null,
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('RESEND_API_KEY', 'test-key');
  vi.stubEnv('RESEND_FROM_EMAIL', 'pedidos@jobys.cl');
  vi.stubEnv('STOREFRONT_BASE_URL', '');
  mocks.auth.mockResolvedValue({ user: { id: 'admin-1', email: 'admin@jobys.cl' } });
  mocks.template.mockResolvedValue(null);
  mocks.createToken.mockResolvedValue({ id: 'token-1' });
  mocks.revokeToken.mockResolvedValue({});
  mocks.send.mockResolvedValue({ data: { id: 'email-1' }, error: null });
});

test('sends the stored cart reminder for pending orders with a signed order link and current products only', async () => {
  mocks.order.mockResolvedValue(order('pending'));
  mocks.template.mockResolvedValue(stored(
    '<ul>{{#each items}}<li>{{name}}</li>{{/each}}</ul><a href="{{cartUrl}}">Volver</a>',
    '{{#each items}}{{name}};{{/each}} {{cartUrl}}',
  ));
  const response = await POST(request('abandoned_cart_reminder'), context);
  expect(response.status).toBe(200);
  expect(mocks.template).toHaveBeenCalledWith({ where: { key_locale: { key: 'abandoned_cart_reminder', locale: 'es-CL' } } });
  const email = mocks.send.mock.calls[0][0];
  expect(email.to).toEqual(['customer@example.com']);
  expect(email.from).toBe('Jobys - Juegos de Mesa <pedidos@jobys.cl>');
  expect(email.subject).toBe('Hola <Ana>');
  expect(email.html).toContain('<li>Catan &amp; Co</li><li>Azul</li></ul>');
  expect(email.html).not.toContain('Cancelado');
  expect(email.tags).toEqual([{ name: 'type', value: 'abandoned_cart_reminder' }, { name: 'mode', value: 'customer' }]);
  const secret = email.text.match(/^Catan & Co;Azul; https:\/\/jobys\.cl\/api\/orders\/order-123456\/access\?token=([a-f0-9]{64})$/)![1];
  expect(mocks.createToken.mock.calls[0][0].data).toMatchObject({
    token: `order_access_order-123456_${createHash('sha256').update(secret).digest('hex')}`,
    customerId: 'customer-1', email: 'customer@example.com', used: false,
  });
  expect(mocks.revokeToken).not.toHaveBeenCalled();
});

test('sends review requests for delivered orders with product review links and no access token', async () => {
  mocks.order.mockResolvedValue(order('delivered'));
  const response = await POST(request('product_review_request'), context);
  expect(response.status).toBe(200);
  const email = mocks.send.mock.calls[0][0];
  // Built-in fallback content is used because no stored template is mocked.
  expect(email.subject).toBe('¿Qué te parecieron los juegos que compraste en Jobys?');
  expect(email.html).toContain('¡Hola, &lt;Ana&gt;!');
  expect(email.html).toContain('href="https://jobys.cl/juegos/catan?variantSKU&#x3D;SKU-1#reviews"');
  expect(email.text).toContain('• Azul — Escribir una reseña: https://jobys.cl/juegos/azul?variantSKU=SKU+3#reviews');
  expect(email.text).not.toContain('Cancelado');
  expect(mocks.createToken).not.toHaveBeenCalled();
});

test('shows the primary thumbnail of each item in the review email', async () => {
  mocks.order.mockResolvedValue({
    ...order('delivered'),
    items: [{
      quantity: 1,
      cancellations: [],
      variant: {
        id: 'variant-1',
        sku: 'SKU-1',
        mediaLinks: [{ role: 'gallery', sort: 0, media: { url: 'https://cdn.example.com/x.webp', thumbUrl: null } }, { role: 'primary', sort: 1, media: { url: 'https://cdn.example.com/catan.webp', thumbUrl: 'https://cdn.example.com/catan-thumb.webp' } }],
        product: { name: 'Catan', slug: 'catan', mediaLinks: [] },
      },
    }],
  });
  mocks.template.mockResolvedValue(stored(
    '{{#each items}}{{#if imageUrl}}<img src="{{imageUrl}}" alt="{{name}}">{{/if}}{{/each}}',
    '{{#each items}}{{name}}{{/each}}',
  ));
  expect((await POST(request('product_review_request'), context)).status).toBe(200);
  expect(mocks.send.mock.calls[0][0].html).toContain('<img src="https://cdn.example.com/catan-thumb.webp" alt="Catan">');
});

test.each([
  ['abandoned_cart_reminder', 'delivered'],
  ['product_review_request', 'pending'],
  ['product_review_request', 'shipped'],
])('rejects %s for %s orders without sending', async (kind, status) => {
  mocks.order.mockResolvedValue(order(status));
  expect((await POST(request(kind), context)).status).toBe(400);
  expect(mocks.send).not.toHaveBeenCalled();
});

test('rejects unknown kinds and unauthenticated requests', async () => {
  expect((await POST(request('welcome'), context)).status).toBe(400);
  mocks.auth.mockResolvedValue(null);
  expect((await POST(request('product_review_request'), context)).status).toBe(401);
  expect(mocks.order).not.toHaveBeenCalled();
});

test('previews go only to the admin and never issue a working access token', async () => {
  mocks.order.mockResolvedValue(order('pending'));
  expect((await POST(request('abandoned_cart_reminder', true), context)).status).toBe(200);
  const email = mocks.send.mock.calls[0][0];
  expect(email.to).toEqual(['admin@jobys.cl']);
  expect(email.subject).toBe('[Vista previa] ¿Retomamos tu carrito de Jobys?');
  expect(email.text).toContain('token=VISTA_PREVIA');
  expect(mocks.createToken).not.toHaveBeenCalled();
});

test('revokes the new token and reports a generic error when the provider rejects the email', async () => {
  mocks.order.mockResolvedValue(order('pending'));
  mocks.send.mockResolvedValue({ data: null, error: { message: 'customer@example.com rejected' } });
  const log = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const response = await POST(request('abandoned_cart_reminder'), context);
    expect(response.status).toBe(500);
    expect(mocks.revokeToken).toHaveBeenCalledExactlyOnceWith({
      where: { id: 'token-1' }, data: { used: true, usedAt: expect.any(Date) },
    });
    expect(log).toHaveBeenCalledExactlyOnceWith('Order engagement email failed.');
  } finally {
    log.mockRestore();
  }
});

test('does not send to customers with a placeholder email address', async () => {
  mocks.order.mockResolvedValue({ ...order('delivered'), customer: { email: 'ana@sin-email.invalid', firstName: 'Ana' } });
  const response = await POST(request('product_review_request'), context);
  expect(response.status).toBe(400);
  expect(mocks.send).not.toHaveBeenCalled();
});
