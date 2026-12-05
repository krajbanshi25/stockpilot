import { useEffect, useState } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { useFetcher, useLoaderData, useSearchParams } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import { fetchTrackedVariants } from "../lib/inventory.server";
import { parseThreshold, stockStatus } from "../lib/stock";
import { getOverrides, getSettings, setOverride } from "../models/stockpilot.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { admin, session } = await authenticate.admin(request);
  const shop = session.shop;
  const q = (new URL(request.url).searchParams.get("q") || "").trim().toLowerCase();

  const [{ variants, truncated }, settings, overrides] = await Promise.all([
    fetchTrackedVariants(admin),
    getSettings(shop),
    getOverrides(shop),
  ]);

  const rows = variants
    .filter(
      (v) =>
        !q ||
        v.displayName.toLowerCase().includes(q) ||
        (v.sku ?? "").toLowerCase().includes(q),
    )
    .map((v) => ({
      variantId: v.variantId,
      displayName: v.displayName,
      sku: v.sku,
      available: v.available,
      override: overrides.get(v.variantId) ?? null,
    }));

  return { rows, truncated, defaultThreshold: settings.defaultThreshold };
};

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const form = await request.formData();
  const variantId = String(form.get("variantId") || "");
  const raw = String(form.get("threshold") ?? "").trim();

  if (!variantId.startsWith("gid://shopify/ProductVariant/")) {
    return { ok: false, error: "Unknown product variant." };
  }

  // An empty value removes the override, so the variant uses the shop default.
  const threshold = raw === "" ? null : parseThreshold(raw);
  if (raw !== "" && threshold === null) {
    return { ok: false, error: "Enter a whole number between 0 and 100,000." };
  }

  await setOverride(session.shop, variantId, threshold);
  return { ok: true, error: null };
};

export default function Thresholds() {
  const { rows, truncated, defaultThreshold } = useLoaderData<typeof loader>();
  const [searchParams, setSearchParams] = useSearchParams();

  return (
    <s-page heading="Thresholds">
      <s-section>
        <s-paragraph>
          Every variant uses the default threshold of <s-text type="strong">{defaultThreshold}</s-text>{" "}
          (change it in <s-link href="/app/settings">Settings</s-link>). Set a custom
          number for best-sellers or slow movers. Leave it blank to use the default.
        </s-paragraph>
        <s-search-field
          label="Search products"
          labelAccessibilityVisibility="exclusive"
          placeholder="Search by product name or SKU"
          value={searchParams.get("q") ?? ""}
          onChange={(e) => {
            const value = e.currentTarget.value;
            setSearchParams(value ? { q: value } : {});
          }}
        />
      </s-section>

      <s-section padding="none">
        {rows.length === 0 ? (
          <s-box padding="base">
            <s-paragraph>No tracked products match.</s-paragraph>
          </s-box>
        ) : (
          <s-table>
            <s-table-header-row>
              <s-table-header listSlot="primary">Product</s-table-header>
              <s-table-header>SKU</s-table-header>
              <s-table-header format="numeric">Available</s-table-header>
              <s-table-header>Custom threshold</s-table-header>
            </s-table-header-row>
            <s-table-body>
              {rows.map((row) => (
                <ThresholdRow key={row.variantId} row={row} defaultThreshold={defaultThreshold} />
              ))}
            </s-table-body>
          </s-table>
        )}
      </s-section>
      {truncated && (
        <s-paragraph>
          <s-text color="subdued">Showing the first 1,000 variants (demo limit).</s-text>
        </s-paragraph>
      )}
    </s-page>
  );
}

function ThresholdRow({
  row,
  defaultThreshold,
}: {
  row: {
    variantId: string;
    displayName: string;
    sku: string | null;
    available: number;
    override: number | null;
  };
  defaultThreshold: number;
}) {
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();
  const [value, setValue] = useState(row.override === null ? "" : String(row.override));
  const saving = fetcher.state !== "idle";
  const status = stockStatus(row.available, row.override ?? defaultThreshold);

  useEffect(() => {
    if (fetcher.state === "idle" && fetcher.data) {
      if (fetcher.data.ok) shopify.toast.show("Threshold saved");
      else shopify.toast.show(fetcher.data.error ?? "Could not save", { isError: true });
    }
  }, [fetcher.state, fetcher.data, shopify]);

  return (
    <s-table-row>
      <s-table-cell>
        <s-stack direction="inline" gap="small" alignItems="center">
          <s-text>{row.displayName}</s-text>
          {status === "out" && <s-badge tone="critical">Out</s-badge>}
          {status === "low" && <s-badge tone="warning">Low</s-badge>}
        </s-stack>
      </s-table-cell>
      <s-table-cell>{row.sku ?? "—"}</s-table-cell>
      <s-table-cell>{row.available}</s-table-cell>
      <s-table-cell>
        <s-grid gridTemplateColumns="minmax(120px, 1fr) auto" gap="small" alignItems="center">
          <s-number-field
            label={`Threshold for ${row.displayName}`}
            labelAccessibilityVisibility="exclusive"
            placeholder={`Default (${defaultThreshold})`}
            min={0}
            max={100000}
            step={1}
            value={value}
            onInput={(e) => setValue(e.currentTarget.value)}
          />
          <s-button
            variant="secondary"
            {...(saving ? { loading: true } : {})}
            onClick={() =>
              fetcher.submit(
                { variantId: row.variantId, threshold: value },
                { method: "POST" },
              )
            }
          >
            Save
          </s-button>
        </s-grid>
      </s-table-cell>
    </s-table-row>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
