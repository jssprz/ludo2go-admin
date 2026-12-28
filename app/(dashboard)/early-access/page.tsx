import { prisma } from '@jssprz/ludo2go-database';
import { EarlyAccessTable } from './early-access-table';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { getOutOfStockWaitingBySku, OUT_OF_STOCK_VARIANT_PREFIX } from '@/lib/out-of-stock-waiting';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';


export const metadata = {
  title: 'Acceso Anticipado',
  description: 'Gestiona los registros de acceso anticipado',
};

export default async function EarlyAccessPage() {
  const emails = await prisma.earlyAccessEmail.findMany({
    orderBy: {
      createdAt: 'desc',
    },
  });

  // Calculate stats
  const totalEmails = emails.length;
  const notifiedCount = emails.filter((e) => e.notified).length;
  const convertedCount = emails.filter((e) => e.convertedToUser).length;
  const conversionRate = totalEmails > 0 ? ((convertedCount / totalEmails) * 100).toFixed(1) : 0;

  // Source breakdown
  const sourceBreakdown = emails.reduce((acc, e) => {
    const source = e.source || 'Unknown';
    acc[source] = (acc[source] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  // Out-of-stock variant registrations, summarized per variant SKU
  const waitingBySku = await getOutOfStockWaitingBySku();
  const variantSummary = Object.values(
    emails.reduce((acc, e) => {
      if (!e.source?.startsWith(OUT_OF_STOCK_VARIANT_PREFIX)) return acc;
      const sku = e.source.slice(OUT_OF_STOCK_VARIANT_PREFIX.length);
      const row = (acc[sku] ??= { sku, registrations: 0, notified: 0, converted: 0, waiting: waitingBySku.get(sku)?.waiting ?? 0 });
      row.registrations++;
      if (e.notified) row.notified++;
      if (e.convertedToUser) row.converted++;
      return acc;
    }, {} as Record<string, { sku: string; registrations: number; notified: number; converted: number; waiting: number }>)
  ).sort((a, b) => b.registrations - a.registrations);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Early Access Emails</h1>
        <p className="text-muted-foreground">
          Manage early access signups collected before launch
        </p>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Total Signups</CardDescription>
            <CardTitle className="text-3xl">{totalEmails}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Notified</CardDescription>
            <CardTitle className="text-3xl">{notifiedCount}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {totalEmails > 0 ? ((notifiedCount / totalEmails) * 100).toFixed(1) : 0}% of total
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Converted to Users</CardDescription>
            <CardTitle className="text-3xl">{convertedCount}</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {conversionRate}% conversion rate
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Top Source</CardDescription>
            <CardTitle className="text-xl">
              {Object.entries(sourceBreakdown).sort((a, b) => (b[1] as number) - (a[1] as number))[0]?.[0] || 'N/A'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {(Object.entries(sourceBreakdown).sort((a, b) => (b[1] as number) - (a[1] as number))[0]?.[1] as number) || 0} signups
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Out-of-stock variant registrations per variant */}
      {variantSummary.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Out-of-Stock Variant Registrations</CardTitle>
            <CardDescription>Registrations per variant SKU</CardDescription>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Variant SKU</TableHead>
                  <TableHead className="text-right">Registrations</TableHead>
                  <TableHead className="text-right">Notified</TableHead>
                  <TableHead className="text-right">Waiting (no order since)</TableHead>
                  <TableHead className="text-right">Converted</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {variantSummary.map((row) => (
                  <TableRow key={row.sku}>
                    <TableCell className="font-mono text-sm">{row.sku}</TableCell>
                    <TableCell className="text-right">{row.registrations}</TableCell>
                    <TableCell className="text-right">{row.notified}</TableCell>
                    <TableCell className="text-right">{row.waiting}</TableCell>
                    <TableCell className="text-right">{row.converted}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Email Table */}
      <EarlyAccessTable emails={emails} />
    </div>
  );
}
