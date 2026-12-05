import type { ActionFunctionArgs } from "react-router";
import { authenticate } from "../shopify.server";
import { fetchVariantForInventoryItem } from "../lib/inventory.server";
import { effectiveThreshold, evaluateStock, formatAlertMessage } from "../lib/stock";
import { sendAlert } from "../lib/notify.server";
import {
  getOverride,
  getSettings,
  getStockState,
  logAlert,
  setStockState,
} from "../models/stockpilot.server";

/**
 * inventory_levels/update fires whenever stock changes at any location.
 * We re-read the variant's total quantity, compare it to its threshold and
 * alert once when it crosses into low stock.
 */
export const action = async ({ request }: ActionFunctionArgs) => {
  const { shop, admin, payload } = await authenticate.webhook(request);

  // No admin context means the app was uninstalled; nothing to do.
  if (!admin) return new Response();

  try {
    const inventoryItemId = (payload as { inventory_item_id?: number })
      .inventory_item_id;
    if (!inventoryItemId) return new Response();

    const variant = await fetchVariantForInventoryItem(admin, inventoryItemId);
    if (!variant) return new Response();

    const settings = await getSettings(shop);
    const threshold = effectiveThreshold(
      settings.defaultThreshold,
      await getOverride(shop, variant.variantId),
    );
    const previous = await getStockState(shop, variant.variantId);
    const result = evaluateStock({
      available: variant.available,
      threshold,
      wasLow: previous?.isLow ?? false,
    });

    const shouldSend = result.shouldAlert && settings.alertsEnabled;

    if (shouldSend) {
      const channels = await sendAlert({
        shop,
        message: formatAlertMessage({
          shop,
          variantName: variant.displayName,
          available: variant.available,
          threshold,
        }),
        slackWebhookUrl: settings.slackWebhookUrl,
        alertEmail: settings.alertEmail,
      });
      await logAlert({
        shop,
        variantId: variant.variantId,
        variantName: variant.displayName,
        available: variant.available,
        threshold,
        channels,
      });
    }

    await setStockState(shop, variant.variantId, result.isLow, shouldSend);
  } catch (error) {
    // Respond 200 anyway so Shopify doesn't retry forever; the error is logged.
    console.error(`[StockPilot] inventory webhook failed for ${shop}`, error);
  }

  return new Response();
};
