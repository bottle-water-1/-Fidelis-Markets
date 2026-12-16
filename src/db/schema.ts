import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

/**
 * Postgres schema for Fidelis Markets.
 *
 * Conventions:
 * - Primary keys are application-generated UUID strings so the same inserts work
 *   on hosted Postgres and on PGlite (no extension required).
 * - Money is stored as BIGINT minor units (cents). Never floats.
 * - Timestamps are timestamptz and returned to the app as Date objects; repos
 *   normalise them to ISO strings at the boundary.
 * - Status/role columns are text + CHECK constraints rather than PG enums, so
 *   adding a value later is a normal migration instead of an enum rewrite.
 */

export const users = pgTable(
  "users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    status: text("status").notNull().default("pending_verification"),
    emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true, mode: "date" }),
    role: text("role").notNull().default("client"),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true, mode: "date" }),
    adminNotes: text("admin_notes").notNull().default(""),
    locale: text("locale").notNull().default("en"),
    totpSecret: text("totp_secret"),
    totpEnabled: boolean("totp_enabled").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("users_email_key").on(table.email),
    check("users_email_lowercase", sql`${table.email} = lower(${table.email})`),
    check(
      "users_status_check",
      sql`${table.status} in ('pending_verification', 'active', 'restricted', 'suspended', 'closed')`,
    ),
    index("users_created_at_idx").on(table.createdAt),
  ],
);

export const userProfiles = pgTable(
  "user_profiles",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    firstName: text("first_name").notNull().default(""),
    lastName: text("last_name").notNull().default(""),
    displayName: text("display_name").notNull().default(""),
    phone: text("phone"),
    country: text("country"),
    username: text("username"),
    dob: timestamp("dob", { withTimezone: false, mode: "date" }),
    referralId: text("referral_id"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("user_profiles_username_key").on(table.username),
    uniqueIndex("user_profiles_referral_id_key").on(table.referralId),
    check(
      "user_profiles_username_lowercase",
      sql`${table.username} is null or ${table.username} = lower(${table.username})`,
    ),
    check(
      "user_profiles_referral_lowercase",
      sql`${table.referralId} is null or ${table.referralId} = lower(${table.referralId})`,
    ),
  ],
);

export const staffUsers = pgTable(
  "staff_users",
  {
    id: text("id").primaryKey(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: text("role").notNull(),
    status: text("status").notNull().default("active"),
    totpSecret: text("totp_secret"),
    totpEnabled: boolean("totp_enabled").notNull().default(false),
    lastLoginAt: timestamp("last_login_at", { withTimezone: true, mode: "date" }),
    lastStepUpAt: timestamp("last_step_up_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("staff_users_email_key").on(table.email),
    check("staff_users_email_lowercase", sql`${table.email} = lower(${table.email})`),
    check("staff_users_status_check", sql`${table.status} in ('active', 'disabled')`),
  ],
);

/**
 * Demo-only, per-client controls operated from the admin user action menu.
 * These flags deliberately do not represent real payment, execution or
 * custody state — they only drive notices and gates inside the demo portal.
 */
export const userControls = pgTable(
  "user_controls",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    upgradeSignal: boolean("upgrade_signal").notNull().default(false),
    upgradePlan: boolean("upgrade_plan").notNull().default(false),
    signalStrength: integer("signal_strength").notNull().default(0),
    tradesRequiredForWithdrawal: integer("trades_required_for_withdrawal").notNull().default(0),
    /** SHA-256 of an admin-issued demo code. Never returned to clients. */
    withdrawalCodeHash: text("withdrawal_code_hash"),
    withdrawalCodeIssuedAt: timestamp("withdrawal_code_issued_at", {
      withTimezone: true,
      mode: "date",
    }),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedBy: text("updated_by").references(() => staffUsers.id, { onDelete: "set null" }),
  },
  (table) => [
    check(
      "user_controls_signal_strength_check",
      sql`${table.signalStrength} >= 0 and ${table.signalStrength} <= 100`,
    ),
    check(
      "user_controls_trades_required_check",
      sql`${table.tradesRequiredForWithdrawal} >= 0 and ${table.tradesRequiredForWithdrawal} <= 1000`,
    ),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    audience: text("audience").notNull(),
    tokenHash: text("token_hash").notNull(),
    ip: text("ip"),
    userAgent: text("user_agent"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    revokedAt: timestamp("revoked_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_key").on(table.tokenHash),
    index("sessions_user_idx").on(table.userId, table.audience),
    index("sessions_expiry_idx").on(table.expiresAt),
    check("sessions_audience_check", sql`${table.audience} in ('user', 'admin')`),
  ],
);

export const accounts = pgTable(
  "accounts",
  {
    id: text("id").primaryKey(),
    ownerType: text("owner_type").notNull(),
    ownerId: text("owner_id").notNull(),
    kind: text("kind").notNull(),
    currency: text("currency").notNull().default("USD"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("accounts_owner_kind_key").on(
      table.ownerType,
      table.ownerId,
      table.kind,
      table.currency,
    ),
    index("accounts_owner_idx").on(table.ownerType, table.ownerId),
    check("accounts_owner_type_check", sql`${table.ownerType} in ('user', 'platform')`),
  ],
);

export const ledgerTransactions = pgTable(
  "ledger_transactions",
  {
    id: text("id").primaryKey(),
    type: text("type").notNull(),
    idempotencyKey: text("idempotency_key"),
    reference: text("reference"),
    memo: text("memo"),
    createdBy: text("created_by"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("ledger_transactions_idempotency_key").on(table.idempotencyKey),
    index("ledger_transactions_created_idx").on(table.createdAt),
    index("ledger_transactions_type_idx").on(table.type),
  ],
);

export const ledgerEntries = pgTable(
  "ledger_entries",
  {
    id: text("id").primaryKey(),
    transactionId: text("transaction_id")
      .notNull()
      .references(() => ledgerTransactions.id, { onDelete: "cascade" }),
    accountId: text("account_id")
      .notNull()
      .references(() => accounts.id),
    direction: text("direction").notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("USD"),
  },
  (table) => [
    index("ledger_entries_transaction_idx").on(table.transactionId),
    index("ledger_entries_account_idx").on(table.accountId),
    check("ledger_entries_direction_check", sql`${table.direction} in ('debit', 'credit')`),
    check("ledger_entries_amount_check", sql`${table.amountCents} > 0`),
  ],
);

export const auditEvents = pgTable(
  "audit_events",
  {
    id: text("id").primaryKey(),
    actorType: text("actor_type").notNull(),
    actorId: text("actor_id"),
    actorEmail: text("actor_email"),
    actorRole: text("actor_role"),
    action: text("action").notNull(),
    targetType: text("target_type"),
    targetId: text("target_id"),
    ip: text("ip"),
    before: jsonb("before_json").$type<unknown>(),
    after: jsonb("after_json").$type<unknown>(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("audit_events_created_idx").on(table.createdAt),
    index("audit_events_actor_idx").on(table.actorId),
    index("audit_events_action_idx").on(table.action),
  ],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
});

/**
 * Fixed-window rate limiting that survives serverless cold starts. One row per
 * key; the upsert is atomic so concurrent requests cannot both slip through.
 */
export const rateLimits = pgTable(
  "rate_limits",
  {
    key: text("key").primaryKey(),
    count: integer("count").notNull().default(0),
    resetAt: timestamp("reset_at", { withTimezone: true, mode: "date" }).notNull(),
  },
  (table) => [index("rate_limits_reset_idx").on(table.resetAt)],
);

/**
 * Phase 1 — identity verification. One row per submission attempt; rejected
 * applications stay in history and a resubmission reuses the row (incrementing
 * resubmission_count) so there is always a single current application.
 */
export const kycApplications = pgTable(
  "kyc_applications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: text("status").notNull().default("draft"),
    firstName: text("first_name").notNull(),
    lastName: text("last_name").notNull(),
    email: text("email").notNull(),
    phone: text("phone").notNull(),
    dob: text("dob").notNull(),
    addressLine1: text("address_line1").notNull(),
    addressLine2: text("address_line2"),
    city: text("city").notNull(),
    state: text("state"),
    country: text("country").notNull(),
    nationality: text("nationality").notNull(),
    documentType: text("document_type").notNull(),
    socialHandle: text("social_handle"),
    submittedAt: timestamp("submitted_at", { withTimezone: true, mode: "date" }),
    decidedAt: timestamp("decided_at", { withTimezone: true, mode: "date" }),
    reviewerId: text("reviewer_id").references(() => staffUsers.id, { onDelete: "set null" }),
    decisionReason: text("decision_reason"),
    resubmissionCount: integer("resubmission_count").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("kyc_applications_user_idx").on(table.userId, table.createdAt),
    index("kyc_applications_status_idx").on(table.status, table.submittedAt),
    uniqueIndex("kyc_applications_active_user_key")
      .on(table.userId)
      .where(sql`${table.status} in ('submitted', 'in_review', 'approved')`),
    check(
      "kyc_applications_status_check",
      sql`${table.status} in ('draft', 'submitted', 'in_review', 'approved', 'rejected')`,
    ),
    check(
      "kyc_applications_document_type_check",
      sql`${table.documentType} in ('passport', 'national_id', 'drivers_license')`,
    ),
    check("kyc_applications_email_lowercase", sql`${table.email} = lower(${table.email})`),
  ],
);

export const kycDocuments = pgTable(
  "kyc_documents",
  {
    id: text("id").primaryKey(),
    applicationId: text("application_id")
      .notNull()
      .references(() => kycApplications.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: text("kind").notNull(),
    side: text("side").notNull().default("front"),
    /** Null for demo/seed metadata where no object was uploaded. */
    storageKey: text("storage_key"),
    fileName: text("file_name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull().default(0),
    uploadedAt: timestamp("uploaded_at", { withTimezone: true, mode: "date" })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("kyc_documents_application_idx").on(table.applicationId),
    index("kyc_documents_user_idx").on(table.userId),
    check(
      "kyc_documents_kind_check",
      sql`${table.kind} in ('passport', 'national_id', 'drivers_license')`,
    ),
    check("kyc_documents_side_check", sql`${table.side} in ('front', 'back', 'single')`),
    check("kyc_documents_size_check", sql`${table.sizeBytes} >= 0`),
  ],
);

/**
 * Deposit intents. Money only moves when finance approves: the approval posts
 * a balanced ledger transaction and records its id on the request.
 */
export const depositRequests = pgTable(
  "deposit_requests",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    method: text("method").notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("USD"),
    status: text("status").notNull().default("pending"),
    clientNote: text("client_note"),
    proofKey: text("proof_key"),
    proofFileName: text("proof_file_name"),
    proofMimeType: text("proof_mime_type"),
    proofSizeBytes: bigint("proof_size_bytes", { mode: "number" }),
    proofUploadedAt: timestamp("proof_uploaded_at", { withTimezone: true, mode: "date" }),
    decisionReason: text("decision_reason"),
    reviewedBy: text("reviewed_by").references(() => staffUsers.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: "date" }),
    ledgerTransactionId: text("ledger_transaction_id").references(() => ledgerTransactions.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("deposit_requests_reference_key").on(table.reference),
    index("deposit_requests_user_idx").on(table.userId, table.createdAt),
    index("deposit_requests_status_idx").on(table.status, table.createdAt),
    check(
      "deposit_requests_method_check",
      sql`${table.method} in ('usdt_trc20', 'usdt_erc20', 'bitcoin', 'ethereum')`,
    ),
    check(
      "deposit_requests_status_check",
      sql`${table.status} in ('pending', 'approved', 'rejected', 'cancelled')`,
    ),
    check("deposit_requests_amount_check", sql`${table.amountCents} > 0`),
  ],
);

/**
 * Withdrawal requests. Funds are held (cash → locked) at request time so a
 * client cannot spend the same balance twice while review is pending.
 */
export const withdrawalRequests = pgTable(
  "withdrawal_requests",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    method: text("method").notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    feeCents: bigint("fee_cents", { mode: "number" }).notNull().default(0),
    netCents: bigint("net_cents", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("USD"),
    status: text("status").notNull().default("awaiting_code"),
    destination: text("destination").notNull(),
    verificationCodeHash: text("verification_code_hash"),
    codeIssuedAt: timestamp("code_issued_at", { withTimezone: true, mode: "date" }),
    codeExpiresAt: timestamp("code_expires_at", { withTimezone: true, mode: "date" }),
    codeAttempts: integer("code_attempts").notNull().default(0),
    codeVerifiedAt: timestamp("code_verified_at", { withTimezone: true, mode: "date" }),
    decisionReason: text("decision_reason"),
    reviewedBy: text("reviewed_by").references(() => staffUsers.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: "date" }),
    holdTransactionId: text("hold_transaction_id").references(() => ledgerTransactions.id, {
      onDelete: "set null",
    }),
    settleTransactionId: text("settle_transaction_id").references(() => ledgerTransactions.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("withdrawal_requests_reference_key").on(table.reference),
    index("withdrawal_requests_user_idx").on(table.userId, table.createdAt),
    index("withdrawal_requests_status_idx").on(table.status, table.createdAt),
    // crypto is a legacy rail kept readable for existing rows.
    check(
      "withdrawal_requests_method_check",
      sql`${table.method} in ('crypto', 'usdt_trc20', 'usdt_erc20', 'bitcoin', 'ethereum')`,
    ),
    check(
      "withdrawal_requests_status_check",
      sql`${table.status} in ('awaiting_code', 'pending', 'approved', 'rejected', 'cancelled')`,
    ),
    check("withdrawal_requests_amount_check", sql`${table.amountCents} > 0`),
    check("withdrawal_requests_fee_check", sql`${table.feeCents} >= 0`),
    check(
      "withdrawal_requests_net_check",
      sql`${table.netCents} = ${table.amountCents} - ${table.feeCents}`,
    ),
  ],
);

/** Internal client-to-client transfers, settled immediately through the ledger. */
export const transfers = pgTable(
  "transfers",
  {
    id: text("id").primaryKey(),
    fromUserId: text("from_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    toUserId: text("to_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reference: text("reference").notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    feeCents: bigint("fee_cents", { mode: "number" }).notNull().default(0),
    note: text("note"),
    status: text("status").notNull().default("completed"),
    ledgerTransactionId: text("ledger_transaction_id").references(() => ledgerTransactions.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("transfers_reference_key").on(table.reference),
    index("transfers_from_idx").on(table.fromUserId, table.createdAt),
    index("transfers_to_idx").on(table.toUserId, table.createdAt),
    check("transfers_amount_check", sql`${table.amountCents} > 0`),
    check("transfers_fee_check", sql`${table.feeCents} >= 0`),
    check("transfers_parties_check", sql`${table.fromUserId} <> ${table.toUserId}`),
    check("transfers_status_check", sql`${table.status} in ('completed', 'failed')`),
  ],
);

/**
 * Phase 2 — demo trading. Each user gets a virtual demo account (default $100k)
 * separate from the real/ledger cash balance. Trades are simulated duration trades.
 */
export const demoAccounts = pgTable(
  "demo_accounts",
  {
    userId: text("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    balanceCents: bigint("balance_cents", { mode: "number" }).notNull().default(10_000_000),
    currency: text("currency").notNull().default("USD"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [check("demo_accounts_balance_check", sql`${table.balanceCents} >= 0`)],
);

export const demoTrades = pgTable(
  "demo_trades",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    symbol: text("symbol").notNull(),
    assetName: text("asset_name").notNull(),
    direction: text("direction").notNull(), // buy | sell
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    leverage: integer("leverage").notNull().default(1),
    durationSeconds: integer("duration_seconds").notNull(),
    entryPrice: text("entry_price").notNull(),
    exitPrice: text("exit_price"),
    status: text("status").notNull().default("open"), // open | won | lost | closed
    payoutCents: bigint("payout_cents", { mode: "number" }).notNull().default(0),
    profitCents: bigint("profit_cents", { mode: "number" }).notNull().default(0),
    openedAt: timestamp("opened_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    index("demo_trades_user_idx").on(table.userId, table.openedAt),
    index("demo_trades_status_idx").on(table.status, table.expiresAt),
    check("demo_trades_direction_check", sql`${table.direction} in ('buy', 'sell')`),
    check(
      "demo_trades_status_check",
      sql`${table.status} in ('open', 'won', 'lost', 'closed')`,
    ),
    check("demo_trades_amount_check", sql`${table.amountCents} > 0`),
    check("demo_trades_leverage_check", sql`${table.leverage} >= 1 and ${table.leverage} <= 100`),
    check("demo_trades_duration_check", sql`${table.durationSeconds} > 0`),
  ],
);

// --- Phase 2 remainder: copy trading, bots/signals, instruments config (lightweight) ---

export const instruments = pgTable(
  "instruments",
  {
    symbol: text("symbol").primaryKey(),
    name: text("name").notNull(),
    assetClass: text("asset_class").notNull(),
    enabled: boolean("enabled").notNull().default(true),
    basePrice: text("base_price").notNull().default("0"),
    decimals: integer("decimals").notNull().default(2),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("instruments_class_idx").on(table.assetClass),
    check("instruments_class_check", sql`${table.assetClass} in ('crypto','stocks','forex','commodities','bonds','indices')`),
  ],
);

export const copyLeaders = pgTable(
  "copy_leaders",
  {
    id: text("id").primaryKey(),
    name: text("name").notNull(),
    bio: text("bio"),
    strategy: text("strategy"),
    riskLevel: text("risk_level").notNull().default("medium"),
    minAllocationCents: bigint("min_allocation_cents", { mode: "number" }).notNull().default(10000),
    performancePct: text("performance_pct").notNull().default("0"),
    winRatePct: integer("win_rate_pct").notNull().default(0),
    followers: integer("followers").notNull().default(0),
    status: text("status").notNull().default("approved"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    check("copy_leaders_risk_check", sql`${table.riskLevel} in ('low','medium','high')`),
    check("copy_leaders_status_check", sql`${table.status} in ('pending','approved','suspended')`),
  ],
);

export const copySubscriptions = pgTable(
  "copy_subscriptions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    leaderId: text("leader_id").notNull().references(() => copyLeaders.id, { onDelete: "cascade" }),
    allocationCents: bigint("allocation_cents", { mode: "number" }).notNull(),
    maxAllocationCents: bigint("max_allocation_cents", { mode: "number" }),
    stopLossPct: integer("stop_loss_pct"),
    status: text("status").notNull().default("active"),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    stoppedAt: timestamp("stopped_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    index("copy_subs_user_idx").on(table.userId),
    index("copy_subs_leader_idx").on(table.leaderId),
    check("copy_subs_status_check", sql`${table.status} in ('active','stopped')`),
    check("copy_subs_alloc_check", sql`${table.allocationCents} > 0`),
  ],
);

export const botProducts = pgTable(
  "bot_products",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(), // bot | signal
    name: text("name").notNull(),
    category: text("category").notNull().default("crypto"),
    description: text("description"),
    successRatePct: integer("success_rate_pct").notNull().default(0),
    dailyProfitPct: text("daily_profit_pct").notNull().default("0"),
    durationDays: integer("duration_days").notNull().default(30),
    minInvestmentCents: bigint("min_investment_cents", { mode: "number" }).notNull().default(10000),
    maxInvestmentCents: bigint("max_investment_cents", { mode: "number" }).notNull().default(10000000),
    priceMonthlyCents: bigint("price_monthly_cents", { mode: "number" }).notNull().default(0),
    tier: text("tier").notNull().default("Pro"),
    features: jsonb("features").$type<string[]>().notNull().default([]),
    pairs: text("pairs"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    check("bot_products_kind_check", sql`${table.kind} in ('bot','signal')`),
  ],
);

export const botSubscriptions = pgTable(
  "bot_subscriptions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    productId: text("product_id").notNull().references(() => botProducts.id, { onDelete: "cascade" }),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull().default(0),
    status: text("status").notNull().default("active"),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    endsAt: timestamp("ends_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    index("bot_subs_user_idx").on(table.userId),
    index("bot_subs_product_idx").on(table.productId),
    check("bot_subs_status_check", sql`${table.status} in ('active','cancelled','expired')`),
  ],
);

// --- Phase 3: plans, loans, referrals, support, CMS ---

export const plans = pgTable(
  "plans",
  {
    id: text("id").primaryKey(),
    category: text("category").notNull(),
    name: text("name").notNull(),
    minAmountCents: bigint("min_amount_cents", { mode: "number" }).notNull(),
    maxAmountCents: bigint("max_amount_cents", { mode: "number" }).notNull(),
    durationDays: integer("duration_days").notNull(),
    roiPct: text("roi_pct").notNull(),
    payoutCadence: text("payout_cadence").notNull().default("end"),
    bonusCents: bigint("bonus_cents", { mode: "number" }).notNull().default(0),
    description: text("description"),
    active: boolean("active").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    check("plans_category_check", sql`${table.category} in ('crypto','stock','real_estate','other')`),
    check("plans_amounts_check", sql`${table.minAmountCents} > 0 and ${table.maxAmountCents} >= ${table.minAmountCents}`),
  ],
);

export const planSubscriptions = pgTable(
  "plan_subscriptions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    planId: text("plan_id").notNull().references(() => plans.id, { onDelete: "cascade" }),
    principalCents: bigint("principal_cents", { mode: "number" }).notNull(),
    expectedReturnCents: bigint("expected_return_cents", { mode: "number" }).notNull().default(0),
    status: text("status").notNull().default("active"),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    maturesAt: timestamp("matures_at", { withTimezone: true, mode: "date" }).notNull(),
    closedAt: timestamp("closed_at", { withTimezone: true, mode: "date" }),
    ledgerTransactionId: text("ledger_transaction_id").references(() => ledgerTransactions.id, { onDelete: "set null" }),
  },
  (table) => [
    index("plan_subs_user_idx").on(table.userId),
    index("plan_subs_plan_idx").on(table.planId),
    check("plan_subs_status_check", sql`${table.status} in ('active','matured','cancelled')`),
    check("plan_subs_principal_check", sql`${table.principalCents} > 0`),
  ],
);

export const planPayouts = pgTable(
  "plan_payouts",
  {
    id: text("id").primaryKey(),
    subscriptionId: text("subscription_id").notNull().references(() => planSubscriptions.id, { onDelete: "cascade" }),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    status: text("status").notNull().default("scheduled"),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true, mode: "date" }).notNull(),
    paidAt: timestamp("paid_at", { withTimezone: true, mode: "date" }),
    ledgerTransactionId: text("ledger_transaction_id").references(() => ledgerTransactions.id, { onDelete: "set null" }),
  },
  (table) => [
    index("plan_payouts_sub_idx").on(table.subscriptionId),
    check("plan_payouts_status_check", sql`${table.status} in ('scheduled','paid','cancelled')`),
  ],
);

export const loanApplications = pgTable(
  "loan_applications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    durationMonths: integer("duration_months").notNull(),
    facilityType: text("facility_type").notNull(),
    monthlyIncomeCents: bigint("monthly_income_cents", { mode: "number" }).notNull().default(0),
    purpose: text("purpose").notNull(),
    status: text("status").notNull().default("pending"),
    decisionReason: text("decision_reason"),
    interestRatePct: text("interest_rate_pct").notNull().default("0"),
    underwritingNotes: text("underwriting_notes").notNull().default(""),
    termsJson: jsonb("terms_json").$type<Record<string, unknown>>(),
    reviewedBy: text("reviewed_by").references(() => staffUsers.id, { onDelete: "set null" }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true, mode: "date" }),
    disbursedAt: timestamp("disbursed_at", { withTimezone: true, mode: "date" }),
    ledgerTransactionId: text("ledger_transaction_id").references(() => ledgerTransactions.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("loan_apps_user_idx").on(table.userId),
    index("loan_apps_status_idx").on(table.status),
    check("loan_apps_status_check", sql`${table.status} in ('pending','approved','rejected','cancelled','disbursed','repaid','defaulted')`),
    check("loan_apps_amount_check", sql`${table.amountCents} >= 100000`),
  ],
);

export const referrals = pgTable(
  "referrals",
  {
    id: text("id").primaryKey(),
    referrerId: text("referrer_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    refereeId: text("referee_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("referrals_referee_key").on(table.refereeId),
    index("referrals_referrer_idx").on(table.referrerId),
  ],
);

export const referralEvents = pgTable(
  "referral_events",
  {
    id: text("id").primaryKey(),
    referralId: text("referral_id").notNull().references(() => referrals.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull().default(0),
    status: text("status").notNull().default("accrued"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("referral_events_ref_idx").on(table.referralId),
  ],
);

export const supportTickets = pgTable(
  "support_tickets",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").references(() => users.id, { onDelete: "set null" }),
    name: text("name").notNull(),
    email: text("email").notNull(),
    subject: text("subject").notNull(),
    status: text("status").notNull().default("open"),
    priority: text("priority").notNull().default("normal"),
    assigneeId: text("assignee_id").references(() => staffUsers.id, { onDelete: "set null" }),
    slaDueAt: timestamp("sla_due_at", { withTimezone: true, mode: "date" }),
    readAt: timestamp("read_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("support_tickets_user_idx").on(table.userId),
    index("support_tickets_assignee_idx").on(table.assigneeId),
    index("support_tickets_status_idx").on(table.status),
    check("support_tickets_status_check", sql`${table.status} in ('open','pending','resolved','closed')`),
  ],
);

export const supportMessages = pgTable(
  "support_messages",
  {
    id: text("id").primaryKey(),
    ticketId: text("ticket_id").notNull().references(() => supportTickets.id, { onDelete: "cascade" }),
    authorType: text("author_type").notNull(),
    authorId: text("author_id"),
    body: text("body").notNull(),
    internal: boolean("internal").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("support_messages_ticket_idx").on(table.ticketId),
    check("support_messages_author_check", sql`${table.authorType} in ('user','staff','system')`),
  ],
);

export const cmsPages = pgTable(
  "cms_pages",
  {
    slug: text("slug").primaryKey(),
    title: text("title").notNull(),
    content: text("content").notNull().default(""),
    published: boolean("published").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
);

export const faqs = pgTable(
  "faqs",
  {
    id: text("id").primaryKey(),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    category: text("category").notNull().default("general"),
    sortOrder: integer("sort_order").notNull().default(0),
    published: boolean("published").notNull().default(true),
  },
);

export const notifications = pgTable(
  "notifications",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    readAt: timestamp("read_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("notifications_user_idx").on(table.userId, table.createdAt),
  ],
);

/** One-time, hashed tokens for email verification and password reset. */
export const authTokens = pgTable(
  "auth_tokens",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: text("type").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true, mode: "date" }).notNull(),
    usedAt: timestamp("used_at", { withTimezone: true, mode: "date" }),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("auth_tokens_hash_key").on(table.tokenHash),
    index("auth_tokens_user_idx").on(table.userId, table.type),
    check("auth_tokens_type_check", sql`${table.type} in ('email_verification','password_reset')`),
  ],
);

// --- Phase 4: dual control, step-up, loan repayment, support workflow, signals feed ---

/**
 * Generic maker/checker queue. Sensitive financial mutations create a pending
 * approval request; a different staff member with the same permission must
 * approve it before the mutation is applied.
 */
export const approvalRequests = pgTable(
  "approval_requests",
  {
    id: text("id").primaryKey(),
    kind: text("kind").notNull(),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull(),
    makerId: text("maker_id")
      .notNull()
      .references(() => staffUsers.id, { onDelete: "restrict" }),
    checkerId: text("checker_id").references(() => staffUsers.id, { onDelete: "set null" }),
    status: text("status").notNull().default("pending"),
    payload: jsonb("payload").$type<Record<string, unknown>>().notNull().default({}),
    decisionReason: text("decision_reason"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [
    index("approval_requests_status_idx").on(table.status, table.createdAt),
    index("approval_requests_target_idx").on(table.targetType, table.targetId),
    check("approval_requests_status_check", sql`${table.status} in ('pending','approved','rejected','cancelled')`),
    check("approval_requests_maker_checker", sql`${table.checkerId} is null or ${table.checkerId} <> ${table.makerId}`),
  ],
);

/** Audit trail of step-up re-authentication (TOTP or password) for sensitive actions. */
export const stepUpEvents = pgTable(
  "step_up_events",
  {
    id: text("id").primaryKey(),
    staffId: text("staff_id")
      .notNull()
      .references(() => staffUsers.id, { onDelete: "cascade" }),
    method: text("method").notNull(),
    ip: text("ip"),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("step_up_events_staff_idx").on(table.staffId, table.createdAt),
    check("step_up_events_method_check", sql`${table.method} in ('totp','password')`),
  ],
);

/** Explicit, audited "view as user" sessions. Never a silent login. */
export const impersonationEvents = pgTable(
  "impersonation_events",
  {
    id: text("id").primaryKey(),
    staffId: text("staff_id")
      .notNull()
      .references(() => staffUsers.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    reason: text("reason").notNull(),
    startedAt: timestamp("started_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true, mode: "date" }),
  },
  (table) => [index("impersonation_staff_idx").on(table.staffId, table.startedAt)],
);

/** Demo signal feed entries shown to entitled signal subscribers. */
export const signalPosts = pgTable(
  "signal_posts",
  {
    id: text("id").primaryKey(),
    productId: text("product_id")
      .notNull()
      .references(() => botProducts.id, { onDelete: "cascade" }),
    symbol: text("symbol").notNull(),
    direction: text("direction").notNull(),
    entryPrice: text("entry_price").notNull(),
    targetPrice: text("target_price"),
    stopPrice: text("stop_price"),
    confidencePct: integer("confidence_pct").notNull().default(0),
    body: text("body").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [
    index("signal_posts_product_idx").on(table.productId, table.createdAt),
    check("signal_posts_direction_check", sql`${table.direction} in ('buy','sell')`),
  ],
);

/** Canned support replies for the admin ticket inbox. */
export const supportCannedReplies = pgTable(
  "support_canned_replies",
  {
    id: text("id").primaryKey(),
    title: text("title").notNull(),
    body: text("body").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
);

/** Demo loan repayment schedule generated on disbursement. */
export const loanRepayments = pgTable(
  "loan_repayments",
  {
    id: text("id").primaryKey(),
    loanId: text("loan_id")
      .notNull()
      .references(() => loanApplications.id, { onDelete: "cascade" }),
    dueAt: timestamp("due_at", { withTimezone: true, mode: "date" }).notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    principalCents: bigint("principal_cents", { mode: "number" }).notNull().default(0),
    interestCents: bigint("interest_cents", { mode: "number" }).notNull().default(0),
    status: text("status").notNull().default("scheduled"),
    paidAt: timestamp("paid_at", { withTimezone: true, mode: "date" }),
    ledgerTransactionId: text("ledger_transaction_id").references(() => ledgerTransactions.id, {
      onDelete: "set null",
    }),
  },
  (table) => [
    index("loan_repayments_loan_idx").on(table.loanId, table.dueAt),
    check("loan_repayments_status_check", sql`${table.status} in ('scheduled','paid','overdue','cancelled')`),
    check("loan_repayments_amount_check", sql`${table.amountCents} > 0`),
  ],
);

/** Editable home/about product sections and localized legal documents. */
export const cmsSections = pgTable(
  "cms_sections",
  {
    id: text("id").primaryKey(),
    key: text("key").notNull(),
    locale: text("locale").notNull().default("en"),
    title: text("title").notNull().default(""),
    body: text("body").notNull().default(""),
    sortOrder: integer("sort_order").notNull().default(0),
    published: boolean("published").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("cms_sections_key_locale").on(table.key, table.locale)],
);

export const legalDocuments = pgTable(
  "legal_documents",
  {
    slug: text("slug").primaryKey(),
    locale: text("locale").notNull().default("en"),
    title: text("title").notNull(),
    content: text("content").notNull().default(""),
    version: text("version").notNull().default("1.0"),
    published: boolean("published").notNull().default(true),
    updatedAt: timestamp("updated_at", { withTimezone: true, mode: "date" }).notNull().defaultNow(),
  },
  (table) => [uniqueIndex("legal_documents_slug_locale").on(table.slug, table.locale)],
);

export const schema = {
  users,
  userProfiles,
  staffUsers,
  sessions,
  accounts,
  ledgerTransactions,
  ledgerEntries,
  auditEvents,
  settings,
  rateLimits,
  kycApplications,
  kycDocuments,
  depositRequests,
  withdrawalRequests,
  transfers,
  demoAccounts,
  demoTrades,
  instruments,
  copyLeaders,
  copySubscriptions,
  botProducts,
  botSubscriptions,
  plans,
  planSubscriptions,
  planPayouts,
  loanApplications,
  referrals,
  referralEvents,
  supportTickets,
  supportMessages,
  cmsPages,
  faqs,
  notifications,
  approvalRequests,
  stepUpEvents,
  impersonationEvents,
  signalPosts,
  supportCannedReplies,
  loanRepayments,
  authTokens,
  cmsSections,
  legalDocuments,
};

export type UserRow = typeof users.$inferSelect;
export type StaffRow = typeof staffUsers.$inferSelect;
export type LedgerTransactionRow = typeof ledgerTransactions.$inferSelect;
export type LedgerEntryRow = typeof ledgerEntries.$inferSelect;
export type KycApplicationRow = typeof kycApplications.$inferSelect;
export type KycDocumentRow = typeof kycDocuments.$inferSelect;
export type DepositRequestRow = typeof depositRequests.$inferSelect;
export type WithdrawalRequestRow = typeof withdrawalRequests.$inferSelect;
export type TransferRow = typeof transfers.$inferSelect;
export type DemoAccountRow = typeof demoAccounts.$inferSelect;
export type DemoTradeRow = typeof demoTrades.$inferSelect;
