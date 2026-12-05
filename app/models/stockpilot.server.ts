import db from "../db.server";

export const DEFAULT_SETTINGS = {
  alertsEnabled: true,
  defaultThreshold: 5,
  slackWebhookUrl: null as string | null,
  alertEmail: null as string | null,
};

export async function getSettings(shop: string) {
  const row = await db.shopSettings.findUnique({ where: { shop } });
  return row ?? { shop, ...DEFAULT_SETTINGS, updatedAt: null };
}

export async function saveSettings(
  shop: string,
  data: {
    alertsEnabled: boolean;
    defaultThreshold: number;
    slackWebhookUrl: string | null;
    alertEmail: string | null;
  },
) {
  return db.shopSettings.upsert({
    where: { shop },
    create: { shop, ...data },
    update: data,
  });
}

/** Map of variantId -> override threshold. */
export async function getOverrides(shop: string): Promise<Map<string, number>> {
  const rows = await db.thresholdOverride.findMany({ where: { shop } });
  return new Map(rows.map((r) => [r.variantId, r.threshold]));
}

export async function getOverride(shop: string, variantId: string) {
  const row = await db.thresholdOverride.findUnique({
    where: { shop_variantId: { shop, variantId } },
  });
  return row?.threshold ?? null;
}

/** threshold === null removes the override (falls back to the shop default). */
export async function setOverride(
  shop: string,
  variantId: string,
  threshold: number | null,
) {
  if (threshold === null) {
    await db.thresholdOverride.deleteMany({ where: { shop, variantId } });
    return;
  }
  await db.thresholdOverride.upsert({
    where: { shop_variantId: { shop, variantId } },
    create: { shop, variantId, threshold },
    update: { threshold },
  });
}

export async function getStockState(shop: string, variantId: string) {
  return db.stockState.findUnique({
    where: { shop_variantId: { shop, variantId } },
  });
}

export async function setStockState(
  shop: string,
  variantId: string,
  isLow: boolean,
  alerted: boolean,
) {
  const lastAlertAt = alerted ? new Date() : undefined;
  await db.stockState.upsert({
    where: { shop_variantId: { shop, variantId } },
    create: { shop, variantId, isLow, lastAlertAt },
    update: { isLow, ...(lastAlertAt ? { lastAlertAt } : {}) },
  });
}

export async function logAlert(data: {
  shop: string;
  variantId: string;
  variantName: string;
  available: number;
  threshold: number;
  channels: string[];
  isTest?: boolean;
}) {
  return db.alertLog.create({
    data: { ...data, channels: data.channels.join(","), isTest: !!data.isTest },
  });
}

export async function recentAlerts(shop: string, take = 20) {
  return db.alertLog.findMany({
    where: { shop },
    orderBy: { createdAt: "desc" },
    take,
  });
}

/** Remove everything StockPilot stored for a shop (used on uninstall). */
export async function deleteShopData(shop: string) {
  await db.$transaction([
    db.shopSettings.deleteMany({ where: { shop } }),
    db.thresholdOverride.deleteMany({ where: { shop } }),
    db.stockState.deleteMany({ where: { shop } }),
    db.alertLog.deleteMany({ where: { shop } }),
  ]);
}
