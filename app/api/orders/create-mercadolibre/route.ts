import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@jssprz/ludo2go-database';
import { auth } from '@/lib/auth';

type MercadoLibreItemInput = {
  variantId: string;
  quantity: number;
  unitPrice: number;
};

type MercadoLibreOrderInput = {
  orderNumber: string;
  buyerFirstName: string;
  buyerLastName: string;
  buyerUsername?: string | null;
  buyerRut?: string | null;
  items: MercadoLibreItemInput[];
  mercadoPagoPaymentId?: string | null;
  saleFee?: number | null;
  mlShippingCost?: number | null;
  mlShipmentId?: string | null;
  shippingAddress?: string | null;
  status?: string | null;
  notes?: string | null;
};

const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'ready_to_ship',
  'shipped',
  'delivered',
  'cancelled',
] as const;

function toNonNegativeInt(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const parsed = Math.round(Number(value));
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

function trimmedOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function formatClp(amount: number): string {
  return `$${amount.toLocaleString('es-CL')}`;
}

function buildMercadoLibreNotes(
  input: MercadoLibreOrderInput,
  saleFee: number | null,
  mlShippingCost: number | null
): string {
  const buyerName = `${input.buyerFirstName} ${input.buyerLastName}`;
  const parts = [`Venta Mercado Libre #${input.orderNumber}`];

  if (input.mercadoPagoPaymentId) {
    parts.push(`Mercado Pago: cobro aprobado #${input.mercadoPagoPaymentId}`);
  }

  const buyerLine = [`Comprador: ${buyerName}`];
  if (input.buyerUsername) buyerLine.push(`(${input.buyerUsername})`);
  if (input.buyerRut) buyerLine.push(`RUT ${input.buyerRut}`);
  parts.push(buyerLine.join(' ') + '.');
  parts.push('Correo técnico no contactable.');

  if (saleFee !== null || mlShippingCost !== null) {
    const charges: string[] = [];
    if (saleFee !== null) charges.push(`cargo por venta ${formatClp(saleFee)}`);
    if (mlShippingCost !== null) charges.push(`envío descontado por ML ${formatClp(mlShippingCost)}`);
    parts.push(`Cargos ML: ${charges.join(', ')}.`);
  }

  if (input.mlShipmentId) {
    parts.push(`Mercado Envíos #${input.mlShipmentId}.`);
  }
  if (input.shippingAddress) {
    parts.push(`Dirección: ${input.shippingAddress}.`);
  }
  if (input.notes) {
    parts.push(input.notes);
  }

  return parts.join(' ');
}

export async function POST(request: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = (await request.json()) as MercadoLibreOrderInput;

    const orderNumber = trimmedOrNull(body.orderNumber);
    const buyerFirstName = trimmedOrNull(body.buyerFirstName);
    const buyerLastName = trimmedOrNull(body.buyerLastName);

    if (!orderNumber || !/^\d+$/.test(orderNumber)) {
      return NextResponse.json(
        { message: 'Mercado Libre order number must contain only digits' },
        { status: 400 }
      );
    }
    if (!buyerFirstName || !buyerLastName) {
      return NextResponse.json(
        { message: 'Buyer first and last name are required' },
        { status: 400 }
      );
    }
    if (!Array.isArray(body.items) || body.items.length === 0) {
      return NextResponse.json({ message: 'At least one item is required' }, { status: 400 });
    }

    const items = body.items.map((item) => ({
      variantId: item.variantId,
      quantity: Math.round(Number(item.quantity)),
      unitPrice: toNonNegativeInt(item.unitPrice),
    }));
    if (
      items.some(
        (item) =>
          !item.variantId ||
          !Number.isFinite(item.quantity) ||
          item.quantity <= 0 ||
          item.unitPrice === null
      )
    ) {
      return NextResponse.json(
        { message: 'Each item needs a variant, a quantity greater than 0, and a valid unit price' },
        { status: 400 }
      );
    }

    const status =
      body.status && (ORDER_STATUSES as readonly string[]).includes(body.status)
        ? (body.status as (typeof ORDER_STATUSES)[number])
        : 'pending';
    const currency = 'CLP';
    const total = items.reduce((sum, item) => sum + item.quantity * (item.unitPrice ?? 0), 0);
    const saleFee = toNonNegativeInt(body.saleFee);
    const mlShippingCost = toNonNegativeInt(body.mlShippingCost);
    const buyerUsername = trimmedOrNull(body.buyerUsername);
    const mercadoPagoPaymentId = trimmedOrNull(body.mercadoPagoPaymentId);

    const notesInput: MercadoLibreOrderInput = {
      ...body,
      orderNumber,
      buyerFirstName,
      buyerLastName,
      buyerUsername,
      buyerRut: trimmedOrNull(body.buyerRut),
      mercadoPagoPaymentId,
      mlShipmentId: trimmedOrNull(body.mlShipmentId),
      shippingAddress: trimmedOrNull(body.shippingAddress),
      notes: trimmedOrNull(body.notes),
      items: [],
    };

    // Mercado Libre prices include IVA, so tax stays at 0. The shipping column
    // holds the shipping cost ML deducted; the buyer's total is what they paid
    // for the items.
    const order = await prisma.order.create({
      data: {
        customer: {
          create: {
            email: `ml-${orderNumber}@sin-email.invalid`,
            firstName: buyerFirstName,
            lastName: buyerLastName,
            username: buyerUsername,
          },
        },
        currency,
        subtotal: total,
        tax: 0,
        shipping: mlShippingCost ?? 0,
        total,
        status,
        fulfillmentMethod: 'delivery',
        notes: buildMercadoLibreNotes(notesInput, saleFee, mlShippingCost),
        items: {
          create: items.map((item) => ({
            variantId: item.variantId,
            quantity: item.quantity,
            unitPrice: item.unitPrice as number,
            currency,
          })),
        },
        payments: {
          create: {
            method: 'wallet',
            status: 'completed',
            amount: total,
            currency,
            providerRef: mercadoPagoPaymentId,
          },
        },
      },
      include: {
        customer: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
        items: {
          include: {
            variant: {
              include: {
                product: true,
              },
            },
          },
        },
      },
    });

    return NextResponse.json(order, { status: 201 });
  } catch (error: any) {
    console.error('Error creating Mercado Libre order:', error);
    const message: string = error?.message || '';
    if (message.includes('Customer_email_key')) {
      return NextResponse.json(
        { message: 'A Mercado Libre order with this number was already imported' },
        { status: 409 }
      );
    }
    if (message.includes('Customer_username_key')) {
      return NextResponse.json({ message: 'Buyer username is already in use' }, { status: 400 });
    }
    return NextResponse.json(
      { message: message || 'Failed to create Mercado Libre order' },
      { status: 500 }
    );
  }
}
