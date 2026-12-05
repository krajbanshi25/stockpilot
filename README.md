# StockPilot: low-stock alerts for Shopify

StockPilot is an embedded Shopify admin app. It watches inventory and alerts the merchant before best-sellers sell out.

**Showcase page:** https://stockpilot-demo-kr.netlify.app (the app itself runs inside a Shopify dev store) · **Code:** https://github.com/krajbanshi25/stockpilot

- **Dashboard:** counts of tracked, low and out-of-stock variants, a restock list sorted by urgency (each row links to the product in Shopify admin), and recent alerts.
- **Thresholds:** a shop-wide default, plus a custom threshold per variant. You can search by product name or SKU.
- **Real-time alerts:** the `inventory_levels/update` webhook checks stock as it changes. An alert fires once when a variant crosses its threshold. It does not repeat on every sale, and it re-arms after a restock.
- **Channels:** every alert goes to the in-app log. Slack (incoming webhook) and email (SMTP) are optional, and a "Send test alert" button checks them.
- **Clean uninstall:** all shop data is deleted when the app is uninstalled.

**Stack:** React Router 7, Shopify App Bridge, Polaris web components, Admin GraphQL API, Prisma (SQLite in dev), Node 22, TypeScript.

## Run it locally

You need:
- Node 22 (`nvm use`; an `.nvmrc` is included).
- A free [Shopify Partner account](https://partners.shopify.com).
- A development store.

```bash
npm install
npx prisma migrate deploy
shopify app dev        # logs you in to Shopify, creates the app, opens a tunnel
```

Press `p` to open the app in your dev store. Add a few products with inventory tracking turned on. Then set a threshold and lower the stock to see an alert.

### Optional: Slack and email

- **Slack:** create an Incoming Webhook in Slack and paste its URL in **Settings**.
- **Email:** set these environment variables before starting the app:

```
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=...
SMTP_PASS=...
SMTP_FROM="StockPilot <alerts@example.com>"
```

## Scripts

| Command | What it does |
|---|---|
| `npm test` | Unit tests for the stock logic (Node test runner) |
| `npm run typecheck` | Type checking |
| `npm run lint` | ESLint |
| `npm run build` | Production build |

## Code tour

- `app/lib/stock.ts`: pure alert logic (thresholds, alert-once and re-arm, validation), with tests in `stock.test.ts`.
- `app/lib/inventory.server.ts`: paginated Admin GraphQL queries.
- `app/lib/notify.server.ts`: Slack and email delivery.
- `app/models/stockpilot.server.ts`: Prisma data access.
- `app/routes/webhooks.inventory_levels.update.tsx`: the real-time check.
- `app/routes/app._index.tsx`, `app.thresholds.tsx`, `app.settings.tsx`: the admin UI.

Scopes: `read_products,read_inventory` (read-only; StockPilot never changes store data).

## Decisions

**Webhook first, no polling.** `inventory_levels/update` fires on every stock change, so alerts arrive within seconds and the app makes no scheduled API calls. The trade-off is that the webhook only carries an inventory item ID, so each event does one small GraphQL lookup for the variant and product.

**Alert once, then re-arm.** Alerting on every sale below the threshold would spam the merchant during a busy day. A variant is marked as alerted when it crosses the threshold and is re-armed only when stock goes back above it. That rule lives in `app/lib/stock.ts` as a pure function with tests.

**Read-only scopes.** `read_products` and `read_inventory` are all it needs. Merchants are more likely to install an app that can't change their store, and app review is simpler.

**Thresholds per variant, with a shop default.** Most merchants want one number. Best-sellers need a higher one. Storing only the overrides keeps the table small.

**Polaris web components.** The current Shopify template uses them, so the app matches the admin without a React UI library.

**What I'd do next:** a daily digest email instead of single alerts, multi-location support (thresholds per location), and Postgres instead of SQLite for production.

The original Shopify template README is kept in `TEMPLATE-README.md`.
