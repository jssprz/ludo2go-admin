'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Loader2, Search, Trash2 } from 'lucide-react';

type Variant = {
  id: string;
  sku: string;
  product: {
    id: string;
    name: string;
  };
};

type OrderItem = {
  variant: Variant;
  quantity: number;
  unitPrice: number;
};

const ORDER_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'ready_to_ship',
  'shipped',
  'delivered',
] as const;

export default function MercadoLibreOrderPage() {
  const router = useRouter();

  // Mercado Libre sale
  const [orderNumber, setOrderNumber] = useState('');
  const [mercadoPagoPaymentId, setMercadoPagoPaymentId] = useState('');
  const [mlShipmentId, setMlShipmentId] = useState('');
  const [status, setStatus] = useState<string>('pending');

  // Buyer
  const [buyerFirstName, setBuyerFirstName] = useState('');
  const [buyerLastName, setBuyerLastName] = useState('');
  const [buyerUsername, setBuyerUsername] = useState('');
  const [buyerRut, setBuyerRut] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');

  // Items
  const [items, setItems] = useState<OrderItem[]>([]);
  const [variantSearch, setVariantSearch] = useState('');
  const [variants, setVariants] = useState<Variant[]>([]);
  const [searchingVariants, setSearchingVariants] = useState(false);

  // ML charges and notes
  const [saleFee, setSaleFee] = useState('');
  const [mlShippingCost, setMlShippingCost] = useState('');
  const [notes, setNotes] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);

  const total = items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0);

  async function handleVariantSearch(query: string) {
    setVariantSearch(query);
    if (query.length < 2) {
      setVariants([]);
      return;
    }

    setSearchingVariants(true);
    try {
      const res = await fetch(`/api/variants/search?q=${encodeURIComponent(query)}`);
      if (res.ok) {
        const data = await res.json();
        setVariants(Array.isArray(data) ? data : data.variants || []);
      }
    } catch (error) {
      console.error('Error searching variants:', error);
    } finally {
      setSearchingVariants(false);
    }
  }

  function addVariant(variant: Variant) {
    setItems((current) => {
      const existing = current.find((item) => item.variant.id === variant.id);
      if (existing) {
        return current.map((item) =>
          item.variant.id === variant.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [...current, { variant, quantity: 1, unitPrice: 0 }];
    });
    setVariantSearch('');
    setVariants([]);
  }

  function updateItem(variantId: string, field: 'quantity' | 'unitPrice', value: number) {
    setItems((current) =>
      current.map((item) =>
        item.variant.id === variantId
          ? {
              ...item,
              [field]: field === 'quantity' ? Math.max(1, value || 1) : Math.max(0, value || 0),
            }
          : item
      )
    );
  }

  function removeItem(variantId: string) {
    setItems((current) => current.filter((item) => item.variant.id !== variantId));
  }

  async function handleCreateOrder() {
    if (!orderNumber.trim() || !buyerFirstName.trim() || !buyerLastName.trim()) {
      alert('Order number, buyer first name and buyer last name are required');
      return;
    }
    if (items.length === 0) {
      alert('Add at least one item');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/orders/create-mercadolibre', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber: orderNumber.trim(),
          mercadoPagoPaymentId,
          mlShipmentId,
          status,
          buyerFirstName,
          buyerLastName,
          buyerUsername,
          buyerRut,
          shippingAddress,
          items: items.map((item) => ({
            variantId: item.variant.id,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
          })),
          saleFee: saleFee === '' ? null : Number(saleFee),
          mlShippingCost: mlShippingCost === '' ? null : Number(mlShippingCost),
          notes,
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => null);
        throw new Error(data?.message || 'Failed to create Mercado Libre order');
      }

      const order = await res.json();
      router.push(`/orders/${order.id}`);
    } catch (error: any) {
      alert(error.message || 'Failed to create Mercado Libre order');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Register Mercado Libre Order</h1>
        <p className="text-muted-foreground">
          Import a Mercado Libre sale. A customer is created from the buyer data and the order is
          registered with its items, payment and Mercado Libre details.
        </p>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Mercado Libre Sale</CardTitle>
              <CardDescription>Identifiers from the Mercado Libre sale</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ml-order-number">Order number *</Label>
                <Input
                  id="ml-order-number"
                  inputMode="numeric"
                  placeholder="2000016224476617"
                  value={orderNumber}
                  onChange={(e) => setOrderNumber(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ml-mp-payment">Mercado Pago payment #</Label>
                <Input
                  id="ml-mp-payment"
                  value={mercadoPagoPaymentId}
                  onChange={(e) => setMercadoPagoPaymentId(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ml-shipment">Mercado Envíos #</Label>
                <Input
                  id="ml-shipment"
                  value={mlShipmentId}
                  onChange={(e) => setMlShipmentId(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ORDER_STATUSES.map((value) => (
                      <SelectItem key={value} value={value}>
                        {value}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Buyer</CardTitle>
              <CardDescription>A customer is created with these details</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="ml-first-name">First name *</Label>
                <Input
                  id="ml-first-name"
                  value={buyerFirstName}
                  onChange={(e) => setBuyerFirstName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ml-last-name">Last name *</Label>
                <Input
                  id="ml-last-name"
                  value={buyerLastName}
                  onChange={(e) => setBuyerLastName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ml-username">Mercado Libre username</Label>
                <Input
                  id="ml-username"
                  value={buyerUsername}
                  onChange={(e) => setBuyerUsername(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="ml-rut">RUT</Label>
                <Input
                  id="ml-rut"
                  placeholder="18.411.078-4"
                  value={buyerRut}
                  onChange={(e) => setBuyerRut(e.target.value)}
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="ml-address">Shipping address</Label>
                <Textarea
                  id="ml-address"
                  rows={2}
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Items</CardTitle>
              <CardDescription>Prices are the final amounts paid, IVA included</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search by product name or SKU..."
                  value={variantSearch}
                  onChange={(e) => handleVariantSearch(e.target.value)}
                  className="pl-8"
                />
              </div>

              {searchingVariants && (
                <div className="flex items-center justify-center py-4">
                  <Loader2 className="h-4 w-4 animate-spin" />
                </div>
              )}

              {variants.length > 0 && (
                <div className="border rounded-lg divide-y max-h-48 overflow-y-auto">
                  {variants.map((variant) => (
                    <button
                      key={variant.id}
                      type="button"
                      onClick={() => addVariant(variant)}
                      className="w-full p-3 text-left hover:bg-muted/50 transition-colors"
                    >
                      <p className="font-medium">{variant.product.name}</p>
                      <p className="text-xs text-muted-foreground">SKU: {variant.sku}</p>
                    </button>
                  ))}
                </div>
              )}

              {items.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  No items added yet. Search a product above to add it.
                </div>
              ) : (
                <div className="border rounded-lg overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Product</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead className="text-right">Price paid</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead></TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {items.map((item) => (
                        <TableRow key={item.variant.id}>
                          <TableCell>
                            <p className="font-medium">{item.variant.product.name}</p>
                            <p className="text-xs text-muted-foreground">SKU: {item.variant.sku}</p>
                          </TableCell>
                          <TableCell className="text-right">
                            <Input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) =>
                                updateItem(item.variant.id, 'quantity', parseInt(e.target.value) || 1)
                              }
                              className="w-16 text-right"
                            />
                          </TableCell>
                          <TableCell className="text-right">
                            <Input
                              type="number"
                              min="0"
                              step="1"
                              value={item.unitPrice}
                              onChange={(e) =>
                                updateItem(item.variant.id, 'unitPrice', parseInt(e.target.value) || 0)
                              }
                              className="w-28 text-right"
                            />
                          </TableCell>
                          <TableCell className="text-right font-medium">
                            {(item.quantity * item.unitPrice).toLocaleString('es-CL')}
                          </TableCell>
                          <TableCell>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() => removeItem(item.variant.id)}
                            >
                              <Trash2 className="h-4 w-4 text-red-500" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Charges & Notes</CardTitle>
              <CardDescription>Mercado Libre fees are saved in the order notes</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="ml-sale-fee">Sale fee (CLP)</Label>
                  <Input
                    id="ml-sale-fee"
                    type="number"
                    min="0"
                    value={saleFee}
                    onChange={(e) => setSaleFee(e.target.value)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="ml-shipping-cost">Shipping cost deducted by ML (CLP)</Label>
                  <Input
                    id="ml-shipping-cost"
                    type="number"
                    min="0"
                    value={mlShippingCost}
                    onChange={(e) => setMlShippingCost(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="ml-notes">Additional notes</Label>
                <Textarea
                  id="ml-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Summary</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex justify-between">
              <span>Items:</span>
              <span>{items.reduce((sum, item) => sum + item.quantity, 0)}</span>
            </div>
            <div className="border-t pt-3 font-bold flex justify-between text-base">
              <span>Total (CLP):</span>
              <span>{total.toLocaleString('es-CL')}</span>
            </div>
            <Button
              onClick={handleCreateOrder}
              disabled={isSubmitting}
              className="w-full"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Creating...
                </>
              ) : (
                'Create Order'
              )}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
