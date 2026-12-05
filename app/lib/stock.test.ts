import { test } from "node:test";
import assert from "node:assert/strict";
import {
  effectiveThreshold,
  evaluateStock,
  formatAlertMessage,
  isValidEmail,
  isValidSlackWebhookUrl,
  parseThreshold,
  sortByUrgency,
  stockStatus,
} from "./stock.ts";

test("effectiveThreshold prefers the per-variant override", () => {
  assert.equal(effectiveThreshold(5, 12), 12);
  assert.equal(effectiveThreshold(5, 0), 0);
  assert.equal(effectiveThreshold(5, null), 5);
  assert.equal(effectiveThreshold(5), 5);
});

test("stockStatus classifies out / low / ok", () => {
  assert.equal(stockStatus(0, 5), "out");
  assert.equal(stockStatus(-2, 5), "out");
  assert.equal(stockStatus(5, 5), "low");
  assert.equal(stockStatus(6, 5), "ok");
});

test("evaluateStock alerts only on the crossing into low stock", () => {
  assert.deepEqual(evaluateStock({ available: 4, threshold: 5, wasLow: false }), {
    isLow: true,
    shouldAlert: true,
    recovered: false,
  });
  // Already low: stay quiet
  assert.equal(
    evaluateStock({ available: 3, threshold: 5, wasLow: true }).shouldAlert,
    false,
  );
  // Restocked: re-arm
  assert.deepEqual(evaluateStock({ available: 20, threshold: 5, wasLow: true }), {
    isLow: false,
    shouldAlert: false,
    recovered: true,
  });
  // Exactly at threshold counts as low
  assert.equal(
    evaluateStock({ available: 5, threshold: 5, wasLow: false }).shouldAlert,
    true,
  );
});

test("parseThreshold accepts whole numbers within range only", () => {
  assert.equal(parseThreshold("7"), 7);
  assert.equal(parseThreshold(" 0 "), 0);
  assert.equal(parseThreshold(3), 3);
  assert.equal(parseThreshold("-1"), null);
  assert.equal(parseThreshold("2.5"), null);
  assert.equal(parseThreshold("abc"), null);
  assert.equal(parseThreshold(""), null);
  assert.equal(parseThreshold("100001"), null);
  assert.equal(parseThreshold(null), null);
});

test("isValidSlackWebhookUrl only allows Slack incoming webhooks over https", () => {
  assert.equal(isValidSlackWebhookUrl("https://hooks.slack.com/services/T0/B0/xyz"), true);
  assert.equal(isValidSlackWebhookUrl("http://hooks.slack.com/services/T0/B0/xyz"), false);
  assert.equal(isValidSlackWebhookUrl("https://hooks.slack.com.evil.io/services/x"), false);
  assert.equal(isValidSlackWebhookUrl("https://example.com/services/x"), false);
  assert.equal(isValidSlackWebhookUrl("not a url"), false);
});

test("isValidEmail does a basic shape check", () => {
  assert.equal(isValidEmail("owner@store.com"), true);
  assert.equal(isValidEmail("owner@store"), false);
  assert.equal(isValidEmail("owner store@x.com"), false);
});

test("formatAlertMessage distinguishes low from out of stock", () => {
  assert.match(
    formatAlertMessage({ shop: "demo.myshopify.com", variantName: "Tee - M", available: 3, threshold: 5 }),
    /low: 3 left \(threshold 5\)/,
  );
  assert.match(
    formatAlertMessage({ shop: "demo.myshopify.com", variantName: "Tee - M", available: 0, threshold: 5 }),
    /OUT OF STOCK/,
  );
});

test("sortByUrgency puts the most critical rows first", () => {
  const rows = [
    { id: "a", available: 4, threshold: 5 },
    { id: "b", available: 0, threshold: 5 },
    { id: "c", available: 1, threshold: 20 },
  ];
  assert.deepEqual(
    sortByUrgency(rows).map((r) => r.id),
    ["c", "b", "a"],
  );
});
