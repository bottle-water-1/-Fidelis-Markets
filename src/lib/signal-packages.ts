/** The signal package used by the admin "Upgrade Signal" dashboard request. */
export const UPGRADE_SIGNAL_PRODUCT_ID = "s1111111-1111-4111-8111-111111111104";
export const UPGRADE_SIGNAL_PRODUCT_NAME = "Premium Trading Signals";
export const UPGRADE_SIGNAL_PRICE_CENTS = 150000;
export const UPGRADE_SIGNAL_STRENGTH = 70;

type SignalProductLike = {
  id: string;
  name: string;
  priceMonthlyCents: number | string;
};

/** Matches the seeded package by stable id, then by the documented name/price. */
export function isUpgradeSignalProduct(product: SignalProductLike): boolean {
  return (
    product.id === UPGRADE_SIGNAL_PRODUCT_ID ||
    (product.name === UPGRADE_SIGNAL_PRODUCT_NAME &&
      Number(product.priceMonthlyCents) === UPGRADE_SIGNAL_PRICE_CENTS)
  );
}

export function findUpgradeSignalProduct<T extends SignalProductLike>(products: T[]): T | undefined {
  return (
    products.find((product) => product.id === UPGRADE_SIGNAL_PRODUCT_ID) ??
    products.find(isUpgradeSignalProduct) ??
    products.find((product) => Number(product.priceMonthlyCents) === UPGRADE_SIGNAL_PRICE_CENTS)
  );
}
