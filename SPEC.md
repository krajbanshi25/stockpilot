# StockPilot: Spec

An embedded Shopify app that warns merchants **before** they run out of stock.

## Users & problem
Small and medium Shopify merchants often find out a best-seller is sold out only when orders stop. StockPilot watches inventory and alerts them as soon as a product drops to a threshold they choose.

## Features (v1, portfolio demo scope)
1. **Low-stock dashboard** (app home)
   - Summary: tracked variants, low-stock count, out-of-stock count
   - Table of variants at or below their threshold, worst first: product, variant, SKU, available, threshold, status badge
   - Recent alerts feed (last 20)
2. **Thresholds**
   - Store-wide default threshold (e.g. 5)
   - Per-variant override, editable from a Thresholds page
3. **Alerts**
   - Triggered by the `inventory_levels/update` webhook
   - Alert fires **once** when a variant crosses below its threshold. It re-arms after the variant is restocked above the threshold (no alert spam)
   - Channels: Slack (incoming webhook URL), email (SMTP, optional), and always an in-app alert log
   - "Send test alert" button on Settings
4. **Settings**: enable/disable alerts, default threshold, Slack webhook URL, alert email
5. **Uninstall cleanup**: delete the shop's data on `app/uninstalled`

## Out of scope (roadmap)
Multi-location thresholds, sales-velocity forecasting ("runs out in 6 days"), purchase-order drafts, daily digest emails, billing.

## Technical design
- **Framework:** Shopify React Router app template (React Router 7, App Bridge, Polaris web components)
- **API:** Admin GraphQL `2026-10`. Scopes: `read_products`, `read_inventory`
- **DB:** Prisma + SQLite (dev). Models: `Session`, `ShopSettings`, `ThresholdOverride`, `StockState`, `AlertLog`
- **Pure logic** in `app/lib/stock.ts` (threshold resolution, crossing detection, validation, message formatting), unit-tested with Node's built-in test runner. No extra test dependencies.
- **Notifications** in `app/lib/notify.server.ts`. Slack uses `fetch`, email uses `nodemailer`, and each is skipped if not configured
- **Limits (demo):** dashboard scans up to 1,000 active variants (4 pages × 250)

## Definition of done
- `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` all pass
- Runs with `shopify app dev` against a Shopify development store (needs the owner's Partner login)
- README with screenshots, setup steps and feature list
