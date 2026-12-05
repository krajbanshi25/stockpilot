import { useEffect, useState } from "react";
import type {
  ActionFunctionArgs,
  HeadersFunction,
  LoaderFunctionArgs,
} from "react-router";
import { useFetcher, useLoaderData } from "react-router";
import { useAppBridge } from "@shopify/app-bridge-react";
import { boundary } from "@shopify/shopify-app-react-router/server";
import { authenticate } from "../shopify.server";
import {
  formatAlertMessage,
  isValidEmail,
  isValidSlackWebhookUrl,
  parseThreshold,
} from "../lib/stock";
import { emailConfigured, sendAlert } from "../lib/notify.server";
import { getSettings, logAlert, saveSettings } from "../models/stockpilot.server";

export const loader = async ({ request }: LoaderFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const s = await getSettings(session.shop);
  return {
    alertsEnabled: s.alertsEnabled,
    defaultThreshold: s.defaultThreshold,
    slackWebhookUrl: s.slackWebhookUrl ?? "",
    alertEmail: s.alertEmail ?? "",
    emailAvailable: emailConfigured(),
  };
};

type FieldErrors = Partial<Record<"defaultThreshold" | "slackWebhookUrl" | "alertEmail", string>>;

export const action = async ({ request }: ActionFunctionArgs) => {
  const { session } = await authenticate.admin(request);
  const shop = session.shop;
  const form = await request.formData();
  const intent = form.get("intent");

  if (intent === "test") {
    const s = await getSettings(shop);
    const message = formatAlertMessage({
      shop,
      variantName: "Sample product - Test alert",
      available: 2,
      threshold: s.defaultThreshold,
    });
    const channels = await sendAlert({
      shop,
      message,
      slackWebhookUrl: s.slackWebhookUrl,
      alertEmail: s.alertEmail,
    });
    await logAlert({
      shop,
      variantId: "test",
      variantName: "Sample product - Test alert",
      available: 2,
      threshold: s.defaultThreshold,
      channels,
      isTest: true,
    });
    return { intent: "test", ok: true, channels, errors: {} as FieldErrors };
  }

  const errors: FieldErrors = {};
  const defaultThreshold = parseThreshold(form.get("defaultThreshold"));
  if (defaultThreshold === null) errors.defaultThreshold = "Enter a whole number from 0 to 100,000.";

  const slack = String(form.get("slackWebhookUrl") || "").trim();
  if (slack && !isValidSlackWebhookUrl(slack)) {
    errors.slackWebhookUrl = "Use a Slack incoming webhook URL (https://hooks.slack.com/services/…).";
  }

  const email = String(form.get("alertEmail") || "").trim();
  if (email && !isValidEmail(email)) errors.alertEmail = "Enter a valid email address.";

  if (Object.keys(errors).length > 0) {
    return { intent: "save", ok: false, channels: [], errors };
  }

  await saveSettings(shop, {
    alertsEnabled: form.get("alertsEnabled") === "true",
    defaultThreshold: defaultThreshold!,
    slackWebhookUrl: slack || null,
    alertEmail: email || null,
  });
  return { intent: "save", ok: true, channels: [], errors: {} as FieldErrors };
};

export default function Settings() {
  const initial = useLoaderData<typeof loader>();
  const fetcher = useFetcher<typeof action>();
  const shopify = useAppBridge();

  const [alertsEnabled, setAlertsEnabled] = useState(initial.alertsEnabled);
  const [threshold, setThreshold] = useState(String(initial.defaultThreshold));
  const [slack, setSlack] = useState(initial.slackWebhookUrl);
  const [email, setEmail] = useState(initial.alertEmail);

  const errors = fetcher.data?.errors ?? {};
  const busy = (intent: string) =>
    fetcher.state !== "idle" && fetcher.formData?.get("intent") === intent;

  useEffect(() => {
    if (fetcher.state !== "idle" || !fetcher.data) return;
    if (fetcher.data.intent === "save") {
      if (fetcher.data.ok) shopify.toast.show("Settings saved");
      else shopify.toast.show("Please fix the highlighted fields", { isError: true });
    } else if (fetcher.data.intent === "test") {
      shopify.toast.show(`Test alert sent via ${fetcher.data.channels.join(", ")}`);
    }
  }, [fetcher.state, fetcher.data, shopify]);

  const save = () =>
    fetcher.submit(
      {
        intent: "save",
        alertsEnabled: String(alertsEnabled),
        defaultThreshold: threshold,
        slackWebhookUrl: slack,
        alertEmail: email,
      },
      { method: "POST" },
    );

  return (
    <s-page heading="Settings">
      <s-button slot="primary-action" variant="primary" onClick={save} {...(busy("save") ? { loading: true } : {})}>
        Save
      </s-button>

      <s-section heading="Alerts">
        <s-stack direction="block" gap="base">
          <s-switch
            label="Send low-stock alerts"
            details="When off, StockPilot keeps tracking stock but sends nothing."
            checked={alertsEnabled}
            onChange={(e) => setAlertsEnabled(e.currentTarget.checked)}
          />
          <s-number-field
            label="Default threshold"
            details="Alert when a variant's total available stock drops to this number or below."
            min={0}
            max={100000}
            step={1}
            value={threshold}
            error={errors.defaultThreshold}
            onInput={(e) => setThreshold(e.currentTarget.value)}
          />
        </s-stack>
      </s-section>

      <s-section heading="Where to send alerts">
        <s-stack direction="block" gap="base">
          <s-paragraph>
            Every alert is recorded on the dashboard. Add Slack and/or email to be
            notified instantly.
          </s-paragraph>
          <s-url-field
            label="Slack incoming webhook URL"
            details="Slack → Apps → Incoming Webhooks → Add to a channel, then paste the URL here."
            placeholder="https://hooks.slack.com/services/…"
            value={slack}
            error={errors.slackWebhookUrl}
            onInput={(e) => setSlack(e.currentTarget.value)}
          />
          <s-email-field
            label="Alert email"
            details={
              initial.emailAvailable
                ? "We'll email this address when stock runs low."
                : "Email sending isn't configured on this server yet (set SMTP_HOST). Saved for later."
            }
            placeholder="you@yourstore.com"
            value={email}
            error={errors.alertEmail}
            onInput={(e) => setEmail(e.currentTarget.value)}
          />
        </s-stack>
      </s-section>

      <s-section slot="aside" heading="Test it">
        <s-stack direction="block" gap="base">
          <s-paragraph>
            Save your settings, then send a sample alert to check everything is
            connected.
          </s-paragraph>
          <s-button
            onClick={() => fetcher.submit({ intent: "test" }, { method: "POST" })}
            {...(busy("test") ? { loading: true } : {})}
          >
            Send test alert
          </s-button>
        </s-stack>
      </s-section>
    </s-page>
  );
}

export const headers: HeadersFunction = (headersArgs) => {
  return boundary.headers(headersArgs);
};
