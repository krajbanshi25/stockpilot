/**
 * Pure stock logic for StockPilot.
 * No framework or database imports here, so it can be unit-tested with plain Node.
 */

export const MAX_THRESHOLD = 100_000;

export type StockStatus = "out" | "low" | "ok";

export interface StockEvaluation {
  isLow: boolean;
  /** True only when the variant has just crossed into low stock. */
  shouldAlert: boolean;
  /** True when a previously-low variant is back above its threshold. */
  recovered: boolean;
}

/** The per-variant override wins; otherwise use the shop default. */
export function effectiveThreshold(
  defaultThreshold: number,
  override?: number | null,
): number {
  return override ?? defaultThreshold;
}

export function stockStatus(available: number, threshold: number): StockStatus {
  if (available <= 0) return "out";
  if (available <= threshold) return "low";
  return "ok";
}

/**
 * Decide whether to alert. An alert fires once when stock crosses to or below
 * the threshold, then re-arms after the variant is restocked above it.
 */
export function evaluateStock(input: {
  available: number;
  threshold: number;
  wasLow: boolean;
}): StockEvaluation {
  const isLow = input.available <= input.threshold;
  return {
    isLow,
    shouldAlert: isLow && !input.wasLow,
    recovered: !isLow && input.wasLow,
  };
}

/** Parse a threshold from form input. Returns null when invalid. */
export function parseThreshold(value: unknown): number | null {
  if (typeof value !== "string" && typeof value !== "number") return null;
  const text = String(value).trim();
  if (!/^\d+$/.test(text)) return null;
  const n = Number(text);
  return n <= MAX_THRESHOLD ? n : null;
}

/** Only accept genuine Slack incoming-webhook URLs (prevents sending data elsewhere). */
export function isValidSlackWebhookUrl(value: string): boolean {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      url.hostname === "hooks.slack.com" &&
      url.pathname.startsWith("/services/")
    );
  } catch {
    return false;
  }
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export function formatAlertMessage(input: {
  shop: string;
  variantName: string;
  available: number;
  threshold: number;
}): string {
  const state =
    input.available <= 0
      ? "is OUT OF STOCK"
      : `is low: ${input.available} left (threshold ${input.threshold})`;
  return `StockPilot · ${input.shop}: "${input.variantName}" ${state}.`;
}

/** Sort low-stock rows worst-first: out of stock, then by how far below threshold. */
export function sortByUrgency<T extends { available: number; threshold: number }>(
  rows: T[],
): T[] {
  return [...rows].sort(
    (a, b) =>
      a.available - a.threshold - (b.available - b.threshold) ||
      a.available - b.available,
  );
}
