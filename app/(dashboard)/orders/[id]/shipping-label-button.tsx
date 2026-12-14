'use client';

import { useState } from 'react';
import type { jsPDF } from 'jspdf';
import { Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

export type ShippingLabelData = {
  orderId: string;
  recipient: string;
  phone: string | null;
  addressLines: string[];
  date: string;
  itemCount: number;
  siteUrl: string;
  logoDataUrl: string | null;
};

const MAX_PACKAGES = 50;

type LabelImages = { orderNumber: string; qr: string; siteQr: string };

// 4x6in (10x15cm) thermal-style label
const LABEL_FORMAT: [number, number] = [100, 150];

function drawLabel(doc: jsPDF, data: ShippingLabelData, images: LabelImages, k: number, n: number) {
  const { orderNumber, qr, siteQr } = images;
  const w = 100;
  const m = 6;
  doc.setLineWidth(0.6);
  doc.rect(3, 3, w - 6, 144);

  if (data.logoDataUrl) {
    const props = doc.getImageProperties(data.logoDataUrl);
    const h = 12;
    const lw = Math.min((props.width / props.height) * h, 50);
    doc.addImage(data.logoDataUrl, props.fileType, m, 6, lw, lw / (props.width / props.height));
  } else {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.text('Jobys', m, 14);
  }
  doc.addImage(siteQr, 'PNG', w - m - 13, 5, 13, 13);
  doc.line(3, 20, w - 3, 20);

  doc.setFontSize(8);
  doc.text('DESTINATARIO', m, 25);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  const nameLines = doc.splitTextToSize(data.recipient, w - 2 * m) as string[];
  doc.text(nameLines.slice(0, 2), m, 32);
  let y = 32 + Math.min(nameLines.length, 2) * 7;

  doc.setFontSize(12);
  for (const line of data.addressLines) {
    for (const part of doc.splitTextToSize(line, w - 2 * m) as string[]) {
      doc.text(part, m, y);
      y += 6;
    }
  }
  doc.setFont('helvetica', 'normal');
  if (data.phone) {
    y += 1;
    doc.setFontSize(11);
    doc.text(`Tel: ${data.phone}`, m, y);
  }

  doc.line(3, 98, w - 3, 98);
  doc.addImage(qr, 'PNG', m, 102, 38, 38);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`Bulto ${k}/${n}`, m + 42, 108);
  doc.setFontSize(11);
  doc.text(`Pedido #${orderNumber}`, m + 42, 115);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(`Fecha: ${data.date}`, m + 42, 121);
  doc.text(`Bultos/items: ${data.itemCount}`, m + 42, 127);
  doc.text(data.siteUrl.replace(/^https?:\/\//, ''), m + 42, 134);
}

export function ShippingLabelButton({ data }: { data: ShippingLabelData }) {
  const [busy, setBusy] = useState(false);
  const [packageCount, setPackageCount] = useState<number | ''>(1);

  async function generate() {
    const n = Math.min(Math.max(Math.floor(Number(packageCount)) || 1, 1), MAX_PACKAGES);
    setBusy(true);
    try {
      const [{ jsPDF }, QRCode] = await Promise.all([import('jspdf'), import('qrcode')]);
      const orderNumber = data.orderId.slice(0, 8).toUpperCase();
      const qr = await QRCode.toDataURL(orderNumber, { margin: 1, width: 400 });
      const siteQr = await QRCode.toDataURL(data.siteUrl, { margin: 1, width: 300 });

      const doc = new jsPDF({ unit: 'mm', format: LABEL_FORMAT });
      for (let k = 1; k <= n; k++) {
        if (k > 1) doc.addPage(LABEL_FORMAT, 'portrait');
        drawLabel(doc, data, { orderNumber, qr, siteQr }, k, n);
      }

      doc.save(`etiqueta-${data.orderId.slice(0, 8)}.pdf`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-end gap-2">
      <div className="grid gap-1">
        <Label htmlFor="shipping-package-count" className="text-xs">
          Bultos
        </Label>
        <Input
          id="shipping-package-count"
          type="number"
          min={1}
          max={MAX_PACKAGES}
          step={1}
          value={packageCount}
          onChange={(e) => setPackageCount(e.target.value === '' ? '' : Number(e.target.value))}
          className="h-8 w-20"
        />
      </div>
      <Button type="button" variant="outline" size="sm" onClick={generate} disabled={busy}>
        <Printer className="w-4 h-4 mr-2" />
        {busy ? 'Generando…' : 'Etiqueta PDF'}
      </Button>
    </div>
  );
}
