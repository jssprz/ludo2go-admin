'use client';

import { useRef, useState } from 'react';
import { Button } from '@/components/ui/button';

type Kind = 'abandoned_cart_reminder' | 'product_review_request';

const COPY: Record<Kind, { label: string; describe: (email: string | null) => string }> = {
  abandoned_cart_reminder: {
    label: 'Enviar recordatorio de compra',
    describe: (email) =>
      `${email ? `Enviar a ${email}` : 'Revisar'} un recordatorio para retomar este pedido pendiente, con los productos y un enlace seguro al pedido. No modifica el pedido ni su estado.`,
  },
  product_review_request: {
    label: 'Solicitar reseñas',
    describe: (email) =>
      `${email ? `Enviar a ${email}` : 'Revisar'} una invitación a reseñar cada producto vigente de este pedido, con enlaces a la sección de reseñas de cada producto.`,
  },
};

export function CustomerEmailButton({ orderId, email, kind }: { orderId: string; email: string | null; kind: Kind }) {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const sending = useRef(false);
  const copy = COPY[kind];

  async function send(preview = false) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch(`/api/orders/${orderId}/customer-email${preview ? '?preview=true' : ''}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ kind }),
      });
      const result: { message?: string } | null = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.message || 'No se pudo enviar el correo.');
      setMessage(result?.message || 'Correo enviado.');
      if (!preview) setConfirming(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'No se pudo enviar el correo.');
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => {
        setConfirming(true);
        setMessage('');
        setError('');
      }}>
        {copy.label}
      </Button>
      {!email && <p className="text-sm text-muted-foreground">El cliente no tiene un correo registrado.</p>}
      {confirming && (
        <div className="space-y-2 text-sm">
          <p>{copy.describe(email)}</p>
          <p>La vista previa se envía solo al correo de tu cuenta de administrador, no al cliente.</p>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => send(true)}>Enviar vista previa a mi correo</Button>
            <Button type="button" size="sm" disabled={busy || !email} onClick={() => send()}>{busy ? 'Enviando…' : 'Enviar correo'}</Button>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setConfirming(false)}>Cancelar</Button>
          </div>
        </div>
      )}
      {message && <p role="status" className="text-sm">{message}</p>}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
