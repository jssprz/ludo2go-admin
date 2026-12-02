import { NextResponse } from 'next/server';
import { z } from 'zod';
import { prisma } from '@jssprz/ludo2go-database';
import { auth } from '@/lib/auth';
import { isPlaceholderCustomerEmail } from '@/lib/customer-email-address';
import {
  IMAGE_MEDIA_LINKS,
  ORDER_ENGAGEMENT_EMAILS,
  activeOrderItems,
  sendOrderEngagementEmail,
  type OrderEngagementEmail,
} from '@/lib/order-engagement-email';

const bodySchema = z.object({
  kind: z.enum(Object.keys(ORDER_ENGAGEMENT_EMAILS) as [OrderEngagementEmail, ...OrderEngagementEmail[]]),
}).strict();

const STATUS_ERRORS: Record<OrderEngagementEmail, string> = {
  abandoned_cart_reminder: 'El recordatorio de compra solo se puede enviar para pedidos pendientes.',
  product_review_request: 'La solicitud de reseñas solo se puede enviar para pedidos entregados.',
};
const SENT: Record<OrderEngagementEmail, string> = {
  abandoned_cart_reminder: 'Recordatorio de compra enviado.',
  product_review_request: 'Solicitud de reseñas enviada.',
};

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await auth();
    if (!session?.user?.id) {
      return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const parsed = bodySchema.safeParse(await request.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ message: 'Tipo de correo no válido.' }, { status: 400 });
    }
    const { kind } = parsed.data;
    const preview = new URL(request.url).searchParams.get('preview') === 'true';
    const previewTo = preview ? session.user.email?.trim() : undefined;
    if (preview && !previewTo) {
      return NextResponse.json({ message: 'Tu cuenta no tiene un correo registrado para recibir la vista previa.' }, { status: 400 });
    }

    const { id } = await params;
    const order = await prisma.order.findUnique({
      where: { id },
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
    });
    if (!order) return NextResponse.json({ message: 'Pedido no encontrado.' }, { status: 404 });
    if (order.status !== ORDER_ENGAGEMENT_EMAILS[kind]) {
      return NextResponse.json({ message: STATUS_ERRORS[kind] }, { status: 400 });
    }
    const email = order.customer?.email?.trim();
    if (!email) {
      return NextResponse.json({ message: 'El cliente no tiene un correo electrónico registrado.' }, { status: 400 });
    }
    if (!previewTo && isPlaceholderCustomerEmail(email)) {
      return NextResponse.json({ message: 'El cliente no tiene un correo electrónico válido.' }, { status: 400 });
    }

    const items = activeOrderItems(order.items);
    if (!items.length) {
      return NextResponse.json({ message: 'El pedido no tiene productos vigentes.' }, { status: 400 });
    }

    await sendOrderEngagementEmail({
      kind,
      order: { id: order.id, customerId: order.customerId, email },
      firstName: order.customer.firstName,
      items,
      previewTo,
    });
    return NextResponse.json({ message: preview ? 'Vista previa enviada a tu correo. No se envió al cliente.' : SENT[kind] });
  } catch {
    // Provider errors can include customer contact details or access URLs.
    console.error('Order engagement email failed.');
    return NextResponse.json({ message: 'No se pudo enviar el correo. Intenta nuevamente.' }, { status: 500 });
  }
}
