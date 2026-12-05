import type { HeadersFunction, LoaderFunctionArgs } from "react-router";
import { useLoaderData } from "react-router";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { fetchTrackedVariants } from "../lib/inventory.server";
import { effectiveThreshold, sortByUrgency, stockStatus } from "../lib/stock";
import { getOverrides, getSettings, recentAlerts } from "../models/stockpilot.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;

  const [{ variants, truncated }, settings, overrides, alerts] = await Promise.all([
    fetchTrackedVariants(admin),
    getSettings(shop),
    getOverrides(shop),
    recentAlerts(shop),
  ]);

  const rows = variants.map((v) => {
    const threshold = effectiveThreshold(
      settings.defaultThreshold,
      overrides.get(v.variantId),
    );
    return { ...v, threshold, status: stockStatus(v.available, threshold) };
  });
  const lowRows = sortByUrgency(rows.filter((r) => r.status !== "ok"));

  return {
    shop,
    truncated,
    alertsEnabled: settings.alertsEnabled,
    defaultThreshold: settings.defaultThreshold,
    channelsConfigured: Boolean(settings.slackWebhookUrl || settings.alertEmail),
    totals: {
      tracked: rows.length,
      low: rows.filter((r) => r.status === "low").length,
      out: rows.filter((r) => r.status === "out").length,
    },
    lowRows,
    alerts: alerts.map((a) => ({ ...a, createdAt: a.createdAt.toISOString() })),
  };
};

function adminProductUrl(shop: string, productId: string) {
  const store = shop.replace(".myshopify.com", "");
  const id = productId.split("/").pop();
  return `https://admin.shopify.com/store/${store}/products/${id}`;
}

export default function Dashboard() {
  const data = useLoaderData<typeof loader>();

  return (
    <s-page heading="Low-stock dashboard">
      <s-button slot="primary-action" href="/app/thresholds">
        Edit thresholds
      </s-button>

      {!data.alertsEnabled && (
        <s-banner tone="warning" heading="Alerts are paused">
          StockPilot is still tracking stock, but won&apos;t send alerts.{" "}
          <s-link href="/app/settings">Turn alerts back on</s-link>
        </s-banner>
      )}
      {data.alertsEnabled && !data.channelsConfigured && (
        <s-banner tone="info" heading="Get alerts outside Shopify">
          Alerts are recorded below. Add a Slack webhook or email in{" "}
          <s-link href="/app/settings">Settings</s-link> to be notified instantly.
        </s-banner>
      )}

      <s-section>
        <s-grid gridTemplateColumns="1fr 1fr 1fr" gap="base">
          <StatTile label="Tracked variants" value={data.totals.tracked} />
          <StatTile label="Low stock" value={data.totals.low} tone="warning" />
          <StatTile label="Out of stock" value={data.totals.out} tone="critical" />
        </s-grid>
      </s-section>

      <s-section heading="Needs restocking">
        {data.lowRows.length === 0 ? (
          <s-paragraph>
            Nothing to restock. Every variant is above its threshold (default: {data.defaultThreshold}).
          </s-paragraph>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header listSlot="primary">Product</s-table-header>
              <s-table-header>SKU</s-table-header>
              <s-table-header format="numeric">Available</s-table-header>
              <s-table-header format="numeric">Threshold</s-table-header>
              <s-table-header listSlot="secondary">Status</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {data.lowRows.map((row) => (
                <s-table-row key={row.variantId}>
                  <s-table-cell>
                    <s-link href={adminProductUrl(data.shop, row.productId)} target="_blank">
                      {row.displayName}
                    </s-link>
                  </s-table-cell>
                  <s-table-cell>{row.sku ?? "—"}</s-table-cell>
                  <s-table-cell>{row.available}</s-table-cell>
                  <s-table-cell>{row.threshold}</s-table-cell>
                  <s-table-cell>
                    {row.status === "out" ? (
                      <s-badge tone="critical">Out of stock</s-badge>
                    ) : (
                      <s-badge tone="warning">Low</s-badge>
                    )}
                  </s-table-cell>
                </s-table-row>
              ))}
            </s-table-body>
          </s-table>
        )}
        {data.truncated && (
          <s-paragraph>
            <s-text color="subdued">
              Showing the first 1,000 variants (demo limit).
            </s-text>
          </s-paragraph>
        )}
      </s-section>

      <s-section slot="aside" heading="Recent alerts">
        {data.alerts.length === 0 ? (
          <s-paragraph>
            <s-text color="subdued">
              No alerts yet. You&apos;ll see one here the moment a product drops to
              its threshold.
            </s-text>
          </s-paragraph>
        ) : (
          <s-stack direction="block" gap="small">
            {data.alerts.map((a) => (
              <s-box key={a.id} padding="small" borderWidth="base" borderRadius="base">
                <s-stack direction="block" gap="small-100">
                  <s-text type="strong">{a.variantName}</s-text>
                  <s-text>
                    {a.available <= 0 ? "Out of stock" : `${a.available} left`} · threshold{" "}
                    {a.threshold}
                    {a.isTest ? " · test" : ""}
                  </s-text>
                  <s-text color="subdued">
                    {new Date(a.createdAt).toLocaleString()} · via {a.channels}
                  </s-text>
                </s-stack>
              </s-box>
            ))}
          </s-stack>
        )}
      </s-section>
    </s-page>
  );
}

function StatTile(props: {
  label: string;
  value: number;
  tone?: "warning" | "critical";
}) {
  return (
    <s-box padding="base" borderWidth="base" borderRadius="base">
      <s-stack direction="block" gap="small-100">
        <s-text color="subdued">{props.label}</s-text>
        <s-heading>{props.value}</s-heading>
        {props.tone && props.value > 0 && (
          <s-badge tone={props.tone}>
            {props.tone === "critical" ? "Act now" : "Reorder soon"}
          </s-badge>
        )}
      </s-stack>
    </s-box>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
