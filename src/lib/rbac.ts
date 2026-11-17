export const STAFF_ROLES = [
  "super_admin",
  "compliance",
  "finance",
  "support",
  "marketing",
  "trading_risk",
  "auditor",
] as const;

export type StaffRole = (typeof STAFF_ROLES)[number];

export const PERMISSIONS = [
  "users.read",
  "users.write",
  "kyc.review",
  "deposits.review",
  "withdrawals.review",
  "ledger.read",
  "ledger.adjust",
  "plans.manage",
  "trading.manage",
  "loans.review",
  "referrals.manage",
  "tickets.manage",
  "cms.manage",
  "settings.manage",
  "staff.manage",
  "audit.read",
  "reports.read",
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const READ_ONLY: Permission[] = [
  "users.read",
  "ledger.read",
  "audit.read",
  "reports.read",
];

export const ROLE_PERMISSIONS: Record<StaffRole, Permission[]> = {
  super_admin: [...PERMISSIONS],
  compliance: ["users.read", "kyc.review", "audit.read", "reports.read", "users.write"],
  finance: [
    "users.read",
    "deposits.review",
    "withdrawals.review",
    "ledger.read",
    "ledger.adjust",
    "loans.review",
    "reports.read",
    "audit.read",
  ],
  support: ["users.read", "tickets.manage", "deposits.review", "withdrawals.review", "reports.read"],
  marketing: ["users.read", "cms.manage", "referrals.manage", "reports.read"],
  trading_risk: ["users.read", "trading.manage", "plans.manage", "reports.read", "audit.read"],
  auditor: READ_ONLY,
};

export const ROLE_LABELS: Record<StaffRole, string> = {
  super_admin: "Super Admin",
  compliance: "Compliance",
  finance: "Finance",
  support: "Support",
  marketing: "Marketing",
  trading_risk: "Trading & Risk",
  auditor: "Auditor",
};

export function can(role: StaffRole | string, permission: Permission): boolean {
  const perms = ROLE_PERMISSIONS[role as StaffRole];
  return Boolean(perms?.includes(permission));
}

export function permissionsFor(role: StaffRole | string): Permission[] {
  return ROLE_PERMISSIONS[role as StaffRole] ?? [];
}

export function isStaffRole(value: string): value is StaffRole {
  return (STAFF_ROLES as readonly string[]).includes(value);
}
