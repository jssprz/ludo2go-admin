# Ludo2Go Admin Dashboard

Admin dashboard for the Ludo2Go board game e-commerce platform, built with Next.js 15 App Router.

## Stack

- **Framework** — [Next.js 15](https://nextjs.org) (App Router, Turbopack)
- **Language** — [TypeScript](https://www.typescriptlang.org)
- **Auth** — [Auth.js v5](https://authjs.dev) (GitHub, Google, and Credentials providers)
- **Database** — [NeonDB](https://neon.tech) (Postgres) via [Prisma](https://www.prisma.io) + [Drizzle ORM](https://orm.drizzle.team)
- **Styling** — [Tailwind CSS](https://tailwindcss.com) + [Shadcn UI](https://ui.shadcn.com/)
- **i18n** — [next-intl](https://next-intl-docs.vercel.app/) (English / Spanish)
- **Rich Text** — [Tiptap](https://tiptap.dev)
- **Media** — [Vercel Blob](https://vercel.com/docs/storage/vercel-blob)
- **Analytics** — [Vercel Analytics](https://vercel.com/analytics)
- **Deployment** — [Vercel](https://vercel.com)

## Getting Started

### 1. Install dependencies

```bash
pnpm install
```

### 2. Set up environment variables

Copy `.env.example` to `.env.local` and fill in the required values:

```bash
cp .env.example .env.local
```

Required variables:

| Variable | Description |
|---|---|
| `DATABASE_URL` | NeonDB connection string |
| `AUTH_SECRET` | Random secret for Auth.js |
| `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET` | GitHub OAuth app credentials |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Google OAuth app credentials |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob token for media uploads |
| `SENSITIVE_BLOB_STORE_ID` | Private Vercel Blob store for delivery proof photos (accessed via Vercel OIDC; locally run `vercel env pull` to get `VERCEL_OIDC_TOKEN`) |
| `RESEND_API_KEY` | Resend API key for transactional and weekly report emails |
| `RESEND_FROM_EMAIL` | Verified sender address used for emails (optional). Order status emails add the display name `Jobys - Juegos de Mesa` when it is a bare address |
| `CRON_SECRET` | Bearer token used to authenticate scheduled Vercel cron requests |

### 3. Generate Prisma client

Order status emails include the current product lines, original and remaining quantities,
cancellation quantities/reasons, complimentary gift labels, line totals, and stored order total
in both HTML and plain text. Internal gift reasons, cancellation details, and admin identifiers
are excluded. Emails are still triggered only by overall order status changes, not item-only edits.

The “Ver mi pedido” link uses `https://jobys.cl/api/orders/{id}/access?token=…`.
Each email creates an independent 90-day `EmailVerificationToken` bound to the order's stored
customer ID and email. Only its SHA-256 hash is stored (with the `order_access_{id}_` prefix).
Sending failures revoke only the newly created token; previous email links remain valid.
Tokens and access URLs must not be logged.
Deploy the storefront access endpoint **before** deploying this admin email change.

The order detail page (Customer card) can also send two manual customer emails, with
a confirmation step and an optional preview to the signed-in admin's own address:

- **Recordatorio de compra** (`abandoned_cart_reminder`, pending orders only): lists the
  order's current products and sets `cartUrl` to a new signed order-access link (same
  token rules as above). Previews use a non-working `token=VISTA_PREVIA` link.
- **Solicitar reseñas** (`product_review_request`, delivered orders only): one item per
  current variant with `reviewUrl` =
  `{STOREFRONT_BASE_URL or https://jobys.cl}/juegos/{slug}?variantSKU={sku}#reviews`.
  The storefront must provide the `#reviews` anchor. Each item also gets `imageUrl`, the
  primary image thumbnail when one exists.

Both render the stored `es-CL` template (`firstName`, `orderNumber`, `year`, `items[]`
with `name` and `productUrl`/`reviewUrl`, plus `cartUrl`) and fall back to built-in
content if it is missing or invalid. Fully cancelled lines are excluded. Sends are not
logged, so the page does not warn about repeated sends.
That endpoint handles login-free order access and the access-request form for invalid/expired links.
No database migration is required.

```bash
pnpm prisma:generate
```

### 4. Run the development server

```bash
pnpm dev
```

The app will be available at http://localhost:3000.

## Supplier Media Downloads

Run `npm run supplier:media -- https://devir.cl/clank-catacumbas` to download
supplier media to a local manifest. The CLI and dashboard media importer honor
`HTTP_PROXY`, `HTTPS_PROXY` and `NO_PROXY` (including lowercase equivalents).
Transient connection failures are retried; terminal network errors include the
resource URL and underlying error code. Configure trusted certificates with
`NODE_EXTRA_CA_CERTS` when required by your network; do not disable TLS validation.
An HTTP 403 means access was denied by the supplier or network proxy and must be
resolved with that service/network administrator before importing.

## Dashboard Sections

### Customer email templates

Open **Content > Email templates** (`/email-templates`) to create, edit, search,
delete and preview customer-facing emails shared with the storefront. The
HTML, text and sample JSON use a CodeMirror editor and the preview refreshes
automatically (desktop/mobile width, HTML/text/subject tabs). The key is a
free-form lowercase slug (e.g. `product_feedback_request`) that senders use to
load the template; the name is only a human label. Internal admin notifications
and reports do not belong in this table. The shared database must
include the `EmailTemplate` migration and the generated Prisma client.

Records are unique by email type and canonical locale (for example `es-CL`).
Empty sender fields inherit each sending application's defaults; empty reply-to
means no override. Sender domains must be verified with the email provider.
Saves take effect in the shared record immediately; there is no draft/publish
workflow. Updates and deletions reject stale revisions instead of overwriting
another operator's changes. Reload explicitly to discard edits and fetch records.

Order status emails now render from the `order_status_update` / `es-CL` record.
The sender still owns the access token, stored recipient, Resend tags and
`RESEND_FROM_EMAIL` (a configured `Name <addr>` wins unless the template sets
`fromEmail`; `replyToEmail` is applied when set). If the record is missing,
unreadable or fails to render, the built-in email is sent instead.

Use Handlebars escaped variables (`{{customerName}}`), `if`, `unless`, `each`
and `with` blocks. For example:

```handlebars
<h1>Hola {{customerName}}</h1>
{{#each items}}
  <p>{{name}}: {{quantity}} — {{price}}</p>
{{/each}}
{{#if trackingUrl}}<a href="{{trackingUrl}}">Rastrear pedido</a>{{/if}}
```

Raw HTML variables, partials, decorators and custom helpers are not supported.
The preview renders unsaved content with editable, synthetic sample JSON and
reports missing required variables or invalid syntax. Sample JSON is never
persisted. HTML previews are sanitized and sandboxed: external images, scripts
and link navigation are disabled. Stored HTML is not rewritten by the preview.

**This module does not seed existing email content, send test emails or connect
either application's senders.** Existing hardcoded emails remain unchanged.
The sample variables are illustrative, not an already-deployed sender contract.
Both apps must subsequently adopt the same rendering contract, validate dynamic
URLs and load shared templates by key/locale. Recipient selection, token
generation/expiry, actual discounts, calculations and triggers remain in code.
Do not put real customer data or access tokens in preview samples.

Run focused tests with `npx vitest run --config tests/vitest.email-templates.config.ts`.

In the product editor's Details tab, **Save changes** saves without leaving the
editor. **Save and Exit** saves and returns to the product catalog. Failed saves
keep you in the editor and display an error.

The variant editor's Details tab has the same save actions: **Save changes** stays
in the editor, while **Save and Exit** saves and returns to the previous page.

| Route | Description |
|---|---|
| `/products` | Product catalog management |
| `/variants` | Product variant management |
| `/inventory` | Stock levels per location, plus cart demand and out-of-stock waiting counts per variant |
| `/prices` | Pricing management |
| `/orders` | Order management |
| `/orders/mercadolibre` | Manual entry form for Mercado Libre orders |
| `/carts` | Active and abandoned carts with items, subtotal and estimated gain (read-only) |
| `/purchase-orders` | Purchase order management |
| `/customers` | Customer accounts |
| `/brands` | Brand management |
| `/bundles` | Product bundles |
| `/carousels` | Homepage carousel editor |
| `/guides` | Content guides with rich-text editor |
| `/media` | Media library (Vercel Blob) |
| `/promo-codes` | Promotional code management |
| `/stores` | Physical store locations |
| `/pickup-locations` | Click-and-collect points |
| `/suppliers` | Supplier management |
| `/opportunities` | Authenticated supplier stock versus linked external-store availability |
| `/game-categories` | Board game category taxonomy |
| `/game-mechanics` | Game mechanics taxonomy |
| `/game-themes` | Game theme taxonomy |
| `/game-complexities` | Complexity level taxonomy |
| `/board-game-awards` | Award management |
| `/recommendation-profiles` | Match-tool recommendation profiles |
| `/match-tool-analytics` | Match tool usage analytics |
| `/search-analytics` | Search query analytics |
| `/early-access` | Early access product management, including a per-variant summary of out-of-stock variant registrations |
| `/presale` | Pre-sale management |
| `/external-trending` | Competitor best-seller tracker |
| `/admin-users` | Admin user management |

The **Carts** and **Orders** pages show a top-items panel above their tables. It ranks
variants by total quantity across the rows currently visible in the table (top 5, ties
sorted by name).

Carts without a recorded unit price (`unitPriceAtAdd`) use the current base retail price
for their subtotal and estimated gain, matching the customer cart view.

### Inventory ABC classification

The `/inventory` page assigns each variant an ABC grade based on its CLP sales revenue
(quantity × unit price) over the last 365 days. Cancelled orders are excluded.

- Variants are ranked by revenue, highest first.
- **A**: variants that make up the first 80% of total revenue (the variant that crosses 80% is included).
- **B**: variants from 80% up to 95% of total revenue.
- **C**: the remaining variants, plus variants with no CLP sales.

The grade is shown in the table's ABC column and can be filtered (All, A, B, C). Within
each replenishment priority and cart-pressure group, rows are sorted by grade (A first).
Grades are recalculated on each page load.

### Restock notifications

When a variant's available stock (`onHand - reserved`, summed across locations) goes from zero to
a positive value, the app emails every waiting out-of-stock registrant (in `EarlyAccessEmail`, with no order of
that variant since registering) and every customer who has that variant in their wishlist. The check runs
after the stock write in the variant edit form (`PUT /api/variants/[id]`), `PATCH /api/inventory/[id]`, and
purchase order receipt (`POST /api/purchase-orders/[id]/receive`). Stock transfers between locations don't
change the total, so they don't trigger emails. Sending requires `RESEND_API_KEY`; failures are logged and never
fail the stock update.

## External Trending

Supplier authentication, database persistence, and setup for Opportunities are documented in
[docs/opportunities.md](docs/opportunities.md). Apply the Opportunities model migration through the separate `@jssprz/ludo2go-database` package before deployment; Prisma generation alone does not create the tables. Configuration comes from `SupplierIntegration`, credentials remain server environment references, and supplier Notes/private Blob staging are no longer used. Vercel Blob remains required for media only. Supplier costs are never automatically updated.

The `/external-trending` page scrapes best-selling products from competitor stores and displays them as store cards.

Configured sources:

- **Demente Games** — https://dementegames.cl/10-juegos-de-mesa?order=product.sales.desc
- **Magicsur** — https://www.magicsur.cl/15-juegos-de-mesa-magicsur-chile?order=product.sales.desc
- **Updown** — https://www.updown.cl/categoria-producto/juegos-de-mesa/?orderby=popularity&paged=1
- **Antartica** — https://www.antartica.cl/juegos-y-accesorios/entretencion/juegos.html?product_list_order=bestseller&product_list_dir=desc

## Google Merchant Sync

The product sync uses `GOOGLE_MERCHANT_ID` and
`GOOGLE_MERCHANT_SERVICE_ACCOUNT_JSON` for the Merchant API account and credentials.
Each variant is inserted into a data source selected by its mapped content language:

- English (`en`): `GOOGLE_MERCHANT_DATASOURCE_EN_ID`, defaulting to `10791684150`
	(`jobys-catalog-en` in account `5745887023`). Override this ID for other accounts.
- Other languages: the existing `GOOGLE_MERCHANT_DATASOURCE_ID`.

All inputs retain `feedLabel: CL`. Each API data source must accept the input's
`contentLanguage` and `feedLabel` combination. Content language currently comes
from the variant language; it should reflect the submitted title, description,
and landing-page language, not just the physical game's language.
Deploy the changes and run the product sync to send English variants to the new source.

## Deployment

The project is deployed on Vercel. The build command runs Prisma client generation before the Next.js build:

```bash
prisma generate && next build
```

The weekly analytics report is sent to every admin user's email each Monday at 12:00 UTC (09:00 in Santiago during Chilean daylight time). It compares the most recent completed Monday-to-Monday week with the week before it.

The read-only cart activity report (`/api/cron/abandon-carts`, retained for schedule
compatibility) runs each Monday at 11:00 UTC. It never changes cart status fields.
Queries classify carts with stored `active` or `abandoned` status as active when
the cart or any remaining item was updated within the last 30 days; otherwise,
they are classified as abandoned. Exactly 30 days of inactivity counts as
abandoned. Ordered carts are excluded, and empty non-ordered carts are included
in report counts. Customer cart views, customer list filters, product relevance,
and inventory cart demand use the same query-time rule, independent of the cron.
Browsing alone does not count as cart activity; the storefront must update these
timestamps when cart contents change.
The job uses the same `CRON_SECRET` authentication as the other scheduled jobs
and takes effect after deployment to Vercel.
After each authenticated run, it sends a Spanish report to all admin users with
non-empty email addresses, including zero-count runs or a database failure.
The report includes run timestamps, the 30-day cutoff, and active, abandoned,
and total non-ordered cart counts (or an explicit failure when counts are unknown).

Product review requests: when an order's status changes to `delivered`, a `ReviewRequest`
is scheduled 7 days later (one pending or sent request per order). The daily cron
`/api/cron/review-requests` (13:00 UTC) sends `product_review_request` for due pending
requests, omitting products the customer already reviewed. If every product was reviewed,
or the order is no longer delivered, the request is cancelled. Customers whose email ends with
`sin-email.invalid` never receive customer emails (review requests are not scheduled, and manual or status/pickup sends are refused). On success the request is
marked `sent` with `sentAt`; on provider failure it is marked `failed` with a generic `lastError`
and is retried by later daily runs. Each item shows its primary image thumbnail as `imageUrl`
(https only) when one exists.
Active and abandoned counts are each broken down into customer and anonymous
visitor carts. Customer ownership uses the explicit cart customer first, otherwise
a visitor identified with exactly one customer through session events, matching
customer-list attribution. All remaining carts, including unidentified or
ambiguous owners, are counted in the anonymous category so breakdowns reconcile
with the totals. The counts come from one read-only database snapshot.
Delivery requires
`RESEND_API_KEY`; the sender uses `RESEND_FROM_EMAIL` when configured, otherwise
`Jobys Reports <reports@jobys.cl>`. Email failures return HTTP 500.
Each retry produces a fresh read-only snapshot of the counts.
