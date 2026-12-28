import 'server-only';
import { Resend } from 'resend';
import { renderEmailTemplate } from './email-template-rendering';
import { isPlaceholderCustomerEmail } from './customer-email-address';
import { createOrderAccessLink, revokeOrderAccessToken } from './order-access-link';
import { customerTemplateSender, loadCustomerEmailTemplate } from './customer-email-template';

export const ORDER_ENGAGEMENT_EMAILS = {
  abandoned_cart_reminder: 'pending',
  product_review_request: 'delivered',
} as const;
export type OrderEngagementEmail = keyof typeof ORDER_ENGAGEMENT_EMAILS;

export type OrderEngagementItem = { variantId: string; name: string; slug: string; sku: string; imageUrl?: string | null };

type MediaLink = { role: string | null; sort: number | null; media: { url: string; thumbUrl: string | null } };

/** Prisma `select` for image media links; pair with `orderBy: { sort: 'asc' }`. */
export const IMAGE_MEDIA_LINKS = {
  where: { media: { kind: 'image' as const } },
  select: { role: true, sort: true, media: { select: { url: true, thumbUrl: true } } },
  orderBy: { sort: 'asc' as const },
};

type OrderLineInput = {
  quantity: number;
  cancellations: { quantity: number }[];
  variant: {
    id: string;
    sku: string;
    mediaLinks?: MediaLink[];
    product: { name: string; slug: string; mediaLinks?: MediaLink[] };
  };
};

export function thumbnailUrl(links: MediaLink[] | undefined): string | null {
  const link = links?.find((entry) => entry.role === 'primary') ?? links?.[0];
  return link?.media.thumbUrl ?? link?.media.url ?? null;
}

/** Lines the customer still has, one entry per SKU. */
export function activeOrderItems(lines: OrderLineInput[]): OrderEngagementItem[] {
  const items = new Map<string, OrderEngagementItem>();
  for (const line of lines) {
    const cancelled = line.cancellations.reduce((sum, entry) => sum + entry.quantity, 0);
    if (line.quantity - cancelled <= 0) continue;
    const { id, sku, product } = line.variant;
    if (!items.has(sku)) {
      const imageUrl = thumbnailUrl(line.variant.mediaLinks) ?? thumbnailUrl(product.mediaLinks);
      items.set(sku, { variantId: id, name: product.name, slug: product.slug, sku, imageUrl });
    }
  }
  return Array.from(items.values());
}

type SendInput = {
  kind: OrderEngagementEmail;
  order: { id: string; customerId: string; email: string };
  firstName: string | null;
  items: OrderEngagementItem[];
  /** Preview recipient (the admin); the customer's address is never used for previews. */
  previewTo?: string;
};

const LOGO = 'https://u2bzwczvuriijmfq.public.blob.vercel-storage.com/assets/jobys-logo-transparent-no-shadow-cropped.png';
const FOOTER_HTML = `<div style="margin-top: 32px; padding-top: 18px; border-top: 1px solid #e5e7eb; color: #6b7280; font-size: 12px;">
  <p>Jobys protege tu seguridad y privacidad. Nunca te pediremos información personal, como contraseñas o números de tarjeta, por correo electrónico. Si recibes una solicitud de este tipo, no respondas.</p>
  <p>Por favor, no respondas a este correo. Este buzón no está monitoreado.</p>
  <p>© {{year}} Jobys. Todos los derechos reservados.</p>
</div>`;
export const FOOTER_TEXT = `Jobys protege tu seguridad y privacidad. Nunca te pediremos información personal, como contraseñas o números de tarjeta, por correo electrónico. Si recibes una solicitud de este tipo, no respondas.

Por favor, no respondas a este correo. Este buzón no está monitoreado.

© {{year}} Jobys. Todos los derechos reservados.`;
export const wrap = (body: string) => `<div style="font-family: Arial, sans-serif; line-height: 1.6; color: #1f2937; max-width: 600px; margin: 0 auto; padding: 24px;">
  <div style="padding-bottom: 20px; border-bottom: 1px solid #e5e7eb;"><img src="${LOGO}" alt="Jobys" width="130" style="display: block; width: 130px; max-width: 100%; height: auto;"></div>
  ${body}
  ${FOOTER_HTML}
</div>`;

/** Used when the stored template is missing or fails to render; mirrors the stored records' contracts. */
const BUILT_IN: Record<OrderEngagementEmail, { subjectTemplate: string; htmlTemplate: string; textTemplate: string }> = {
  abandoned_cart_reminder: {
    subjectTemplate: '¿Retomamos tu carrito de Jobys?',
    htmlTemplate: wrap('<p>¡Hola{{#if firstName}}, {{firstName}}{{/if}}!</p><p>Dejaste una compra pendiente en Jobys. Si todavía estás pensando en llevarte estos juegos, puedes volver a tu carrito y revisar tu selección antes de pagar.</p>{{#if items}}<ul>{{#each items}}<li>{{name}}</li>{{/each}}</ul>{{/if}}{{#if cartUrl}}<p><a href="{{cartUrl}}">Volver a mi carrito</a></p>{{/if}}<p>¡Que disfrutes tu próxima partida!<br>El equipo de Jobys 🧡</p>'),
    textTemplate: `¡Hola{{#if firstName}}, {{firstName}}{{/if}}!

Dejaste una compra pendiente en Jobys. Si todavía estás pensando en llevarte estos juegos, puedes volver a tu carrito y revisar tu selección antes de pagar.

{{#each items}}• {{name}}
{{/each}}
{{#if cartUrl}}Volver a mi carrito: {{cartUrl}}{{/if}}

¡Que disfrutes tu próxima partida!
El equipo de Jobys 🧡

${FOOTER_TEXT}`,
  },
  product_review_request: {
    subjectTemplate: '¿Qué te parecieron los juegos que compraste en Jobys?',
    htmlTemplate: wrap('<p>¡Hola{{#if firstName}}, {{firstName}}{{/if}}!</p><p>¿Ya pudiste jugar? Cuéntanos qué fue lo que más les gustó en tu mesa y a quién le recomendarías cada juego. Con un par de líneas puedes ayudar a otra persona a elegir su próximo juego.</p>{{#if items}}<ul>{{#each items}}<li>{{#if reviewUrl}}<a href="{{reviewUrl}}">Escribir una reseña de {{name}}</a>{{else}}{{name}}{{/if}}</li>{{/each}}</ul>{{/if}}<p>¡Gracias por compartir tu experiencia!<br>El equipo de Jobys 🧡</p>'),
    textTemplate: `¡Hola{{#if firstName}}, {{firstName}}{{/if}}!

¿Ya pudiste jugar? Cuéntanos qué fue lo que más les gustó en tu mesa y a quién le recomendarías cada juego. Con un par de líneas puedes ayudar a otra persona a elegir su próximo juego.

{{#each items}}• {{name}}{{#if reviewUrl}} — Escribir una reseña: {{reviewUrl}}{{/if}}
{{/each}}

¡Gracias por compartir tu experiencia!
El equipo de Jobys 🧡

${FOOTER_TEXT}`,
  },
};

function storefrontBaseUrl(): string {
  return (process.env.STOREFRONT_BASE_URL?.trim() || 'https://jobys.cl').replace(/\/+$/, '');
}

/** Only https images are embedded, so a bad media URL never reaches the email. */
export function safeImageUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export function productPageUrl(item: Pick<OrderEngagementItem, 'slug' | 'sku'>, hash = ''): string {
  const url = new URL(`/juegos/${encodeURIComponent(item.slug)}`, storefrontBaseUrl());
  url.searchParams.set('variantSKU', item.sku);
  url.hash = hash;
  return url.toString();
}

/** Resolves to the provider message id. */
export async function sendOrderEngagementEmail({ kind, order, firstName, items, previewTo }: SendInput): Promise<string> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) throw new Error('Email service is not configured.');
  if (!previewTo && isPlaceholderCustomerEmail(order.email)) throw new Error('Customer email is not deliverable.');
  let tokenId: string | undefined;
  try {
    let cartUrl: string | null = null;
    if (kind === 'abandoned_cart_reminder') {
      if (previewTo) {
        // Previews go to the admin, so they never carry a working customer access token.
        cartUrl = `https://jobys.cl/api/orders/${encodeURIComponent(order.id)}/access?token=VISTA_PREVIA`;
      } else {
        const access = await createOrderAccessLink(order);
        cartUrl = access.url;
        tokenId = access.tokenId;
      }
    }
    const data = {
      firstName: firstName?.trim() || null,
      orderNumber: order.id.slice(0, 8),
      year: new Date().getFullYear(),
      ...(kind === 'abandoned_cart_reminder'
        ? { cartUrl, items: items.map((item) => ({ name: item.name, productUrl: productPageUrl(item) })) }
        : { items: items.map((item) => ({ name: item.name, imageUrl: safeImageUrl(item.imageUrl), reviewUrl: productPageUrl(item, 'reviews') })) }),
    };

    const template = await loadCustomerEmailTemplate(kind);
    let rendered: ReturnType<typeof renderEmailTemplate> | null = null;
    if (template) {
      try {
        rendered = renderEmailTemplate(template, data);
      } catch {
        console.error(`Email template ${kind} failed; using built-in content.`);
      }
    }
    const content = rendered ?? renderEmailTemplate(BUILT_IN[kind], data);
    const replyTo = rendered ? template?.replyToEmail : null;

    const { data: sent, error } = await new Resend(apiKey).emails.send({
      from: customerTemplateSender(rendered ? template : null, process.env.RESEND_FROM_EMAIL),
      to: [previewTo ?? order.email],
      ...(replyTo ? { replyTo } : {}),
      subject: previewTo ? `[Vista previa] ${content.subject}` : content.subject,
      html: content.html,
      ...(content.text ? { text: content.text } : {}),
      tags: [
        { name: 'type', value: kind },
        { name: 'mode', value: previewTo ? 'preview' : 'customer' },
      ],
    });
    if (error || !sent?.id) throw new Error('Email provider did not accept the email.');
    return sent.id;
  } catch (error) {
    if (tokenId) await revokeOrderAccessToken(tokenId);
    throw error;
  }
}
