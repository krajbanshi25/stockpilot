-- CreateTable
CREATE TABLE "ShopSettings" (
    "shop" TEXT NOT NULL PRIMARY KEY,
    "alertsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "defaultThreshold" INTEGER NOT NULL DEFAULT 5,
    "slackWebhookUrl" TEXT,
    "alertEmail" TEXT,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ThresholdOverride" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shop" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "threshold" INTEGER NOT NULL,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "StockState" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shop" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "isLow" BOOLEAN NOT NULL DEFAULT false,
    "lastAlertAt" DATETIME,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "AlertLog" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "shop" TEXT NOT NULL,
    "variantId" TEXT NOT NULL,
    "variantName" TEXT NOT NULL,
    "available" INTEGER NOT NULL,
    "threshold" INTEGER NOT NULL,
    "channels" TEXT NOT NULL,
    "isTest" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateIndex
CREATE UNIQUE INDEX "ThresholdOverride_shop_variantId_key" ON "ThresholdOverride"("shop", "variantId");

-- CreateIndex
CREATE UNIQUE INDEX "StockState_shop_variantId_key" ON "StockState"("shop", "variantId");

-- CreateIndex
CREATE INDEX "AlertLog_shop_createdAt_idx" ON "AlertLog"("shop", "createdAt");
