import { test } from "node:test";
import assert from "node:assert/strict";
import {
  UPGRADE_SIGNAL_PRICE_CENTS,
  UPGRADE_SIGNAL_PRODUCT_ID,
  UPGRADE_SIGNAL_PRODUCT_NAME,
  UPGRADE_SIGNAL_STRENGTH,
  findUpgradeSignalProduct,
  isUpgradeSignalProduct,
} from "@/lib/signal-packages";

const products = [
  { id: "other", name: "Starter Signals", priceMonthlyCents: 2900 },
  {
    id: UPGRADE_SIGNAL_PRODUCT_ID,
    name: "Renamed Premium Signals",
    priceMonthlyCents: 19900,
  },
];

test("the upgrade signal package is matched by its stable seeded id", () => {
  assert.equal(isUpgradeSignalProduct(products[1]), true);
  assert.equal(isUpgradeSignalProduct(products[0]), false);
  assert.equal(findUpgradeSignalProduct(products)?.id, UPGRADE_SIGNAL_PRODUCT_ID);
});

test("the upgrade signal package is also matched by its documented name and price", () => {
  const renamed = { id: "fresh-id", name: UPGRADE_SIGNAL_PRODUCT_NAME, priceMonthlyCents: 150000 };
  assert.equal(isUpgradeSignalProduct(renamed), true);
  assert.equal(findUpgradeSignalProduct([products[0], renamed])?.id, "fresh-id");
});

test("upgrade completion constants stay aligned with the requested package", () => {
  assert.equal(UPGRADE_SIGNAL_PRICE_CENTS, 150000);
  assert.equal(UPGRADE_SIGNAL_STRENGTH, 70);
});
