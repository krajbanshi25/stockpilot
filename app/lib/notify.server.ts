import nodemailer from "nodemailer";
import { isValidSlackWebhookUrl } from "./stock";

export interface AlertPayload {
  shop: string;
  message: string;
  slackWebhookUrl?: string | null;
  alertEmail?: string | null;
}

export type Channel = "app" | "slack" | "email";

/**
 * Send an alert to every configured channel. Failures are logged, never thrown,
 * so one broken channel can't stop the others (or the webhook response).
 * Returns the channels that succeeded. "app" (the in-app log) always counts.
 */
export async function sendAlert(payload: AlertPayload): Promise<Channel[]> {
  const sent: Channel[] = ["app"];

  if (payload.slackWebhookUrl && isValidSlackWebhookUrl(payload.slackWebhookUrl)) {
    try {
      const res = await fetch(payload.slackWebhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: payload.message }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) sent.push("slack");
      else console.error(`[StockPilot] Slack responded ${res.status}`);
    } catch (error) {
      console.error("[StockPilot] Slack alert failed", error);
    }
  }

  const transport = getMailTransport();
  if (payload.alertEmail && transport) {
    try {
      await transport.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: payload.alertEmail,
        subject: "StockPilot: low stock alert",
        text: payload.message,
      });
      sent.push("email");
    } catch (error) {
      console.error("[StockPilot] Email alert failed", error);
    }
  }

  return sent;
}

let cachedTransport: nodemailer.Transporter | null | undefined;

/** Email is optional: only enabled when SMTP_HOST is set in the environment. */
function getMailTransport() {
  if (cachedTransport !== undefined) return cachedTransport;
  const host = process.env.SMTP_HOST;
  cachedTransport = host
    ? nodemailer.createTransport({
        host,
        port: Number(process.env.SMTP_PORT || 587),
        secure: process.env.SMTP_SECURE === "true",
        auth: process.env.SMTP_USER
          ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
          : undefined,
      })
    : null;
  return cachedTransport;
}

export function emailConfigured() {
  return Boolean(process.env.SMTP_HOST);
}
