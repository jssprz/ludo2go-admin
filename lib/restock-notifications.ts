import { Resend } from 'resend';
import { prisma } from '@jssprz/ludo2go-database';
import { customerTemplateSender } from './customer-email-template';
import { getOutOfStockRegistrations } from './out-of-stock-waiting';

/** Sellable quantity per variant: sum of max(0, onHand - reserved) across locations. Missing variants count as 0. */
export async function getAvailableByVariant(variantIds: string[]): Promise<Map<string, number>> {
  const available = new Map(variantIds.map((id) => [id, 0]));
  if (variantIds.length === 0) return available;

  const rows = await prisma.inventory.findMany({
    where: { variantId: { in: variantIds } },
    select: { variantId: true, onHand: true, reserved: true },
  });
  for (const row of rows) {
    available.set(row.variantId, (available.get(row.variantId) ?? 0) + Math.max(0, row.onHand - row.reserved));
  }
  return available;
}

/**
 * Emails waiting out-of-stock registrants and wishlist customers for every variant whose
 * available stock went from zero to positive since `previous` was captured.
 * Call it after the stock write commits. It never throws, so email failures don't fail the stock update.
 */
export async function notifyRestockedVariants(previous: Map<string, number>): Promise<void> {
  try {
    const variantIds = Array.from(previous.keys());
    const current = await getAvailableByVariant(variantIds);
    const restockedIds = variantIds.filter((id) => (previous.get(id) ?? 0) <= 0 && (current.get(id) ?? 0) > 0);
    if (restockedIds.length === 0) return;

    const apiKey = process.env.RESEND_API_KEY;
    if (!apiKey) {
      console.warn('Restock notifications skipped: RESEND_API_KEY is not configured');
      return;
    }

    const variants = await prisma.productVariant.findMany({
      where: { id: { in: restockedIds } },
      select: {
        id: true,
        sku: true,
        displayTitleShort: true,
        product: { select: { name: true } },
      },
    });
    const wishlistItems = await prisma.wishlistItem.findMany({
      where: { variantId: { in: restockedIds } },
      select: { variantId: true, wishlist: { select: { customer: { select: { email: true } } } } },
    });
    const registrations = await getOutOfStockRegistrations(variants.map((v) => v.sku));

    // Recipients per variant, deduplicated by lowercased email
    const recipientsByVariant = new Map<string, Map<string, string>>();
    const addRecipient = (variantId: string, email: string) => {
      const recipients = recipientsByVariant.get(variantId) ?? new Map<string, string>();
      recipients.set(email.toLowerCase(), email);
      recipientsByVariant.set(variantId, recipients);
    };
    for (const registration of registrations) {
      if (!registration.waiting) continue;
      const variant = variants.find((v) => v.sku === registration.sku);
      if (variant) addRecipient(variant.id, registration.email);
    }
    for (const item of wishlistItems) {
      const email = item.wishlist.customer?.email;
      if (email) addRecipient(item.variantId, email);
    }

    const resend = new Resend(apiKey);
    const from = customerTemplateSender(null, process.env.RESEND_FROM_EMAIL);
    for (const variant of variants) {
      const recipients = recipientsByVariant.get(variant.id);
      if (!recipients) continue;
      const title = [variant.product.name, variant.displayTitleShort].filter(Boolean).join(' - ');
      for (const to of Array.from(recipients.values())) {
        const { error } = await resend.emails.send({
          from,
          to,
          subject: `Jobys: ${title} vuelve a estar disponible`,
          text: [
            `¡Buenas noticias! ${title} ya está disponible nuevamente en Jobys.`,
            '',
            'Te avisamos porque lo tenías en tu lista de favoritos o te registraste para recibir aviso cuando volviera a estar en stock.',
          ].join('\n'),
          tags: [{ name: 'type', value: 'product_restock' }],
        });
        if (error) console.error(`Restock email failed for ${variant.sku} to ${to}: ${error.message}`);
      }
    }
  } catch (error) {
    console.error('Restock notifications failed', error);
  }
}
