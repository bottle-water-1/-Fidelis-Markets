const AUDIT_ACTION_LABELS: Record<string, string> = {
  "demo_trade.opened": "Trade opened",
  "admin.demo_trade_entered": "Admin trade entered",
  "demo.reset": "Trading balance reset",
  "wallet.connect_demo": "Wallet connected",
  "seed.demo_refresh": "Seed data refreshed",
};

const AUDIT_TARGET_LABELS: Record<string, string> = {
  demo_trade: "Trade",
  demo_account: "Trading account",
  demo_trading_limits: "Trading limits",
};

function neutralise(value: string) {
  return value.replace(/demo[._-]?/gi, "").replace(/^[._\s]+|[._\s]+$/g, "");
}

function humanise(value: string) {
  return value
    .replace(/[._-]+/g, " ")
    .trim()
    .split(/\s+/)
    .map((word) => (word ? word[0]!.toUpperCase() + word.slice(1) : ""))
    .join(" ");
}

export function auditActionLabel(action: string) {
  const label = AUDIT_ACTION_LABELS[action] ?? humanise(neutralise(action));
  return label || "Event";
}

export function auditTargetLabel(targetType: string | null) {
  if (!targetType) return null;
  const label = AUDIT_TARGET_LABELS[targetType] ?? humanise(neutralise(targetType));
  return label || null;
}
