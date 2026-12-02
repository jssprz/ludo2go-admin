import 'server-only';
import { Prisma, DeviceType, EventType } from '@prisma/client';
import { prisma } from '@jssprz/ludo2go-database';

export type DashboardTopChannel = { source: string; visits: number };

export async function getDashboardStats({
  totalCustomers,
  totalOrders,
}: {
  totalCustomers: number;
  totalOrders: number;
}) {
  const countEvents = (deviceType: DeviceType, eventType: EventType) =>
    prisma.event.count({ where: { deviceType, eventType } });

  const [
    [avgPriceRow],
    orderSums,
    totalOrderItems,
    customerEventCount,
    [visitRow],
    desktopPurchases,
    mobilePurchases,
    desktopAtoC,
    mobileAtoC,
    desktopSearches,
    mobileSearches,
    desktopProductImprs,
    mobileProductImprs,
    topChannels,
  ] = await Promise.all([
    // First price per variant, averaged across variants that have at least one price.
    prisma.$queryRaw<{ avg: number | null }[]>(Prisma.sql`
      SELECT AVG(amount)::float8 AS avg
      FROM (SELECT DISTINCT ON ("variantId") amount FROM "Price" ORDER BY "variantId") first_prices
    `),
    prisma.order.aggregate({ _sum: { subtotal: true, shipping: true, total: true } }),
    prisma.orderItem.count(),
    prisma.event.count({ where: { customerId: { not: null } } }),
    // Distinct sessions per device type. "other" covers tablet and any other non-null device type.
    prisma.$queryRaw<{ desktop: number; mobile: number; other: number }[]>(Prisma.sql`
      SELECT
        COUNT(DISTINCT CASE WHEN "deviceType" = 'desktop' THEN "sessionId" END)::int AS desktop,
        COUNT(DISTINCT CASE WHEN "deviceType" = 'mobile' THEN "sessionId" END)::int AS mobile,
        COUNT(DISTINCT CASE WHEN "deviceType" IS NOT NULL AND "deviceType" NOT IN ('desktop', 'mobile') THEN "sessionId" END)::int AS other
      FROM "Event"
    `),
    countEvents(DeviceType.desktop, EventType.purchase),
    countEvents(DeviceType.mobile, EventType.purchase),
    countEvents(DeviceType.desktop, EventType.add_to_cart),
    countEvents(DeviceType.mobile, EventType.add_to_cart),
    countEvents(DeviceType.desktop, EventType.search_performed),
    countEvents(DeviceType.mobile, EventType.search_performed),
    countEvents(DeviceType.desktop, EventType.product_impression),
    countEvents(DeviceType.mobile, EventType.product_impression),
    // Last-touch UTM source per session (last UTM source wins, else "direct"), top 6 only.
    prisma.$queryRaw<DashboardTopChannel[]>(Prisma.sql`
      WITH event_sources AS (
        SELECT
          "sessionId",
          "occurredAt",
          NULLIF(LOWER(BTRIM(COALESCE(
            properties #>> '{utm,last,source}',
            properties #>> '{utm,first,source}',
            properties #>> '{utm,source}'
          ))), '') AS utm_source
        FROM "Event"
      ),
      session_sources AS (
        SELECT DISTINCT ON ("sessionId") "sessionId", utm_source
        FROM event_sources
        ORDER BY "sessionId", (utm_source IS NOT NULL) DESC, "occurredAt" DESC
      )
      SELECT COALESCE(utm_source, 'direct') AS source, COUNT(*)::int AS visits
      FROM session_sources
      GROUP BY 1
      ORDER BY visits DESC
      LIMIT 6
    `),
  ]);

  const avg = (sum: number | null | undefined, count: number) => (count ? (sum ?? 0) / count : 0);

  return {
    avgVariantPrice: avgPriceRow?.avg ?? 0,
    avgOrderSize: avg(totalOrderItems, totalOrders),
    avgOrderSubtotal: avg(orderSums._sum.subtotal, totalOrders),
    avgOrderShipping: avg(orderSums._sum.shipping, totalOrders),
    avgOrderTotal: avg(orderSums._sum.total, totalOrders),
    avgCustomerSpent: avg(orderSums._sum.total, totalCustomers),
    avgCustomerVisits: avg(customerEventCount, totalCustomers),
    totalDesktopVisits: visitRow?.desktop ?? 0,
    totalMobileVisits: visitRow?.mobile ?? 0,
    totalOtherVisits: visitRow?.other ?? 0,
    desktopPurchases,
    mobilePurchases,
    desktopAtoC,
    mobileAtoC,
    desktopSearches,
    mobileSearches,
    desktopProductImprs,
    mobileProductImprs,
    topChannels,
  };
}
