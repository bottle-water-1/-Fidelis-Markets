export const BRAND = {
  name: "Fidelis Markets",
  short: "Fidelis",
  monogram: "FM",
  tagline: "Trade. Invest. Grow.",
  descriptor: "Global multi-asset trading & investment platform",
  supportEmail: "support@fidelismarkets.com",
  legalName: "Fidelis Markets Ltd.",
  domain: "fidelismarkets.com",
} as const;

export const NAV_PUBLIC = [
  { label: "Home", href: "/" },
  { label: "About", href: "/about" },
  { label: "Products", href: "/products" },
  { label: "Plans", href: "/plans" },
  { label: "FAQ", href: "/faq" },
  { label: "Contact", href: "/contact" },
] as const;

export type NavItem = {
  label: string;
  href: string;
  icon: string;
};

export type NavGroup = {
  label: string;
  items: NavItem[];
};

/** Client application navigation — mirrors the reference product's IA. */
export const APP_NAV: NavGroup[] = [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", href: "/dashboard", icon: "LayoutDashboard" },
      { label: "Account Statement", href: "/account/statement", icon: "FileText" },
      { label: "Notifications", href: "/notifications", icon: "Bell" },
    ],
  },
  {
    label: "Portfolio & Investments",
    items: [
      { label: "Investment Plans", href: "/investments", icon: "Layers" },
      { label: "My Portfolio", href: "/investments/portfolio", icon: "PieChart" },
      { label: "Performance", href: "/investments/performance", icon: "LineChart" },
    ],
  },
  {
    label: "Trading & Markets",
    items: [
      { label: "Trading Desk", href: "/trade/demo", icon: "FlaskConical" },
      { label: "Trading Dashboard", href: "/trade/demo/dashboard", icon: "Gauge" },
      { label: "Live Trading", href: "/trade/markets", icon: "CandlestickChart" },
      { label: "Trading History", href: "/trade/history", icon: "History" },
      { label: "Copy Trading", href: "/trade/copy", icon: "Users" },
      { label: "AI Trading Bots", href: "/trade/bots", icon: "Bot" },
      { label: "Signals", href: "/trade/signals", icon: "Radio" },
    ],
  },
  {
    label: "Wallet & Funds",
    items: [
      { label: "Deposit Funds", href: "/wallet/deposit", icon: "ArrowDownToLine" },
      { label: "Withdraw Funds", href: "/wallet/withdraw", icon: "ArrowUpFromLine" },
      { label: "Internal Transfer", href: "/wallet/transfer", icon: "Send" },
      { label: "Connect Wallet", href: "/wallet/connect", icon: "Wallet" },
    ],
  },
  {
    label: "Credit & Financing",
    items: [
      { label: "Apply for Credit", href: "/credit/apply", icon: "Banknote" },
      { label: "Credit History", href: "/credit/history", icon: "ClipboardList" },
    ],
  },
  {
    label: "Account",
    items: [
      { label: "Profile Settings", href: "/profile", icon: "UserCog" },
      { label: "Identity Verification", href: "/verify", icon: "ShieldCheck" },
      { label: "Transactions", href: "/transactions", icon: "Receipt" },
    ],
  },
  {
    label: "Growth & Support",
    items: [
      { label: "Referral Program", href: "/referrals", icon: "Gift" },
      { label: "Support Center", href: "/support", icon: "LifeBuoy" },
    ],
  },
];

export const ADMIN_NAV = [
  { label: "Overview", href: "/admin", icon: "Gauge" },
  { label: "Users", href: "/admin/users", icon: "Users" },
  { label: "KYC", href: "/admin/kyc", icon: "Fingerprint" },
  { label: "Deposits", href: "/admin/deposits", icon: "ArrowDownToLine" },
  { label: "Withdrawals", href: "/admin/withdrawals", icon: "ArrowUpFromLine" },
  { label: "Ledger", href: "/admin/ledger", icon: "Receipt" },
  { label: "Plans", href: "/admin/plans", icon: "Layers" },
  { label: "Trades", href: "/admin/trades", icon: "CandlestickChart" },
  { label: "Instruments", href: "/admin/instruments", icon: "BarChart3" },
  { label: "Signals", href: "/admin/signals", icon: "Radar" },
  { label: "Trading Bots", href: "/admin/trading-bots", icon: "Bot" },
  { label: "Copy Trading", href: "/admin/copy-trading", icon: "Copy" },
  { label: "Loans", href: "/admin/loans", icon: "Banknote" },
  { label: "Referrals", href: "/admin/referrals", icon: "Gift" },
  { label: "Support", href: "/admin/support", icon: "LifeBuoy" },
  { label: "CMS", href: "/admin/cms", icon: "FileText" },
  { label: "Reports", href: "/admin/reports", icon: "BarChart3" },
  { label: "Audit", href: "/admin/audit", icon: "ScrollText" },
  { label: "Approvals", href: "/admin/approvals", icon: "CheckCircle2" },
  { label: "Staff", href: "/admin/staff", icon: "UserCog" },
  { label: "Settings", href: "/admin/settings", icon: "Settings" },
  { label: "Security", href: "/admin/security", icon: "ShieldCheck" },
] as const;
