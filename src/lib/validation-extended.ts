import { z } from "zod";
import { isLocale } from "@/lib/i18n";
import { emailSchema, passwordSchema, withdrawalRequestSchema } from "@/lib/validation";

/**
 * Additional request schemas shared by the Phase 1–4 API surface. Existing
 * schemas live in `validation.ts`; everything added after the initial build is
 * collected here so routes stay consistent without editing a common file.
 */

/* ------------------------------- identity -------------------------------- */

export const verifyEmailSchema = z.object({
  token: z.string().trim().min(20).max(200),
});

export const resendVerificationSchema = z.object({
  email: emailSchema,
});

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z.object({
  token: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit reset code"),
  password: passwordSchema,
});

export const clientTotpEnableSchema = z.object({
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit authenticator code"),
});

export const clientTotpDisableSchema = z.object({
  password: z.string().min(1, "Password is required"),
});

export const updateMeSchema = z
  .object({
    firstName: z.string().trim().min(2).max(60).optional(),
    lastName: z.string().trim().min(2).max(60).optional(),
    displayName: z.string().trim().min(2).max(80).optional(),
    phone: z.string().trim().max(40).optional(),
    country: z.string().trim().max(80).optional(),
    locale: z
      .string()
      .min(2)
      .max(35)
      .refine(isLocale, "Unsupported language")
      .optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update",
  });

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: passwordSchema,
});

/* --------------------------------- admin --------------------------------- */

export const adminStepUpSchema = z.object({
  method: z.enum(["password", "totp"]).default("password"),
  password: z.string().min(1).optional(),
  code: z.string().trim().max(10).optional(),
});

export const adminRefreshSchema = z.object({}).optional();

export const updateUserAdminSchema = z.object({
  status: z
    .enum(["pending_verification", "active", "restricted", "suspended", "closed"])
    .optional(),
  adminNotes: z.string().max(5000).optional(),
  locale: z.enum(["en", "et"]).optional(),
  email: emailSchema.optional(),
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  displayName: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  country: z.string().trim().max(80).nullable().optional(),
});

export const impersonateSchema = z.object({
  userId: z.string().trim().min(1),
  reason: z.string().trim().min(8, "Provide a reason of at least 8 characters").max(500),
});

export const approvalDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().max(500).optional().default(""),
});

export const ledgerAdjustmentSchema = z.object({
  userId: z.string().trim().min(1),
  direction: z.enum(["debit", "credit"]),
  amount: z.coerce.number().finite().positive().max(1_000_000),
  reason: z.string().trim().min(8, "Provide a reason of at least 8 characters").max(500),
  idempotencyKey: z.string().trim().min(6).max(120).optional(),
});

export const planUpsertSchema = z.object({
  id: z.string().trim().min(1).optional(),
  category: z.enum(["crypto", "stock", "real_estate", "other"]),
  name: z.string().trim().min(2).max(120),
  minAmount: z.coerce.number().finite().positive(),
  maxAmount: z.coerce.number().finite().positive(),
  durationDays: z.coerce.number().int().positive().max(3650),
  roiPct: z.string().trim().min(1).max(20),
  payoutCadence: z.enum(["end", "daily", "weekly", "monthly"]).default("end"),
  bonus: z.coerce.number().finite().min(0).default(0),
  description: z.string().trim().max(2000).optional().default(""),
  active: z.coerce.boolean().default(true),
});

// A PATCH must not inherit the defaults above: omitted fields keep their stored
// values in /api/admin/plans/[id].
export const planPatchSchema = z.object({
  category: z.enum(["crypto", "stock", "real_estate", "other"]).optional(),
  name: z.string().trim().min(2).max(120).optional(),
  minAmount: z.coerce.number().finite().positive().optional(),
  maxAmount: z.coerce.number().finite().positive().optional(),
  durationDays: z.coerce.number().int().positive().max(3650).optional(),
  roiPct: z.string().trim().min(1).max(20).optional(),
  payoutCadence: z.enum(["end", "daily", "weekly", "monthly"]).optional(),
  bonus: z.coerce.number().finite().min(0).optional(),
  description: z.string().trim().max(2000).optional(),
  active: z.boolean().optional(),
});

export const instrumentUpsertSchema = z.object({
  symbol: z.string().trim().min(1).max(30),
  name: z.string().trim().min(1).max(120),
  assetClass: z.enum(["crypto", "stocks", "forex", "commodities", "bonds", "indices"]),
  basePrice: z.coerce.number().finite().positive(),
  decimals: z.coerce.number().int().min(0).max(8).default(2),
  enabled: z.coerce.boolean().default(true),
});

export const leaderDecisionSchema = z.object({
  decision: z.enum(["approved", "suspended"]),
  reason: z.string().trim().max(500).optional().default(""),
});

export const leaderUpsertSchema = z.object({
  id: z.string().trim().min(1).optional(),
  name: z.string().trim().min(2).max(120),
  bio: z.string().trim().max(2000).optional().default(""),
  strategy: z.string().trim().max(2000).optional().default(""),
  riskLevel: z.enum(["low", "medium", "high"]),
  minAllocation: z.coerce.number().finite().min(0).max(1_000_000),
  performancePct: z.string().trim().max(20).default("0"),
  winRatePct: z.coerce.number().int().min(0).max(100).default(0),
  followers: z.coerce.number().int().min(0).max(1_000_000).default(0),
  status: z.enum(["pending", "approved", "suspended"]).default("approved"),
});

export const botProductUpsertSchema = z.object({
  id: z.string().trim().min(1).optional(),
  kind: z.enum(["bot", "signal"]),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(1).max(40),
  description: z.string().trim().max(2000).optional().default(""),
  successRatePct: z.coerce.number().int().min(0).max(100).default(0),
  dailyProfitPct: z.string().trim().max(20).default("0"),
  durationDays: z.coerce.number().int().positive().max(3650).default(30),
  minInvestment: z.coerce.number().finite().min(0).default(0),
  maxInvestment: z.coerce.number().finite().min(0).default(1000000),
  priceMonthly: z.coerce.number().finite().min(0).default(0),
  tier: z.enum(["Starter", "Pro", "Elite", "Quick", "Supreme", "Premium"]).default("Pro"),
  features: z.array(z.string().trim().max(120)).max(20).default([]),
  pairs: z.string().trim().max(240).optional().default(""),
  active: z.coerce.boolean().default(true),
});

export const loanDecisionExtendedSchema = z.object({
  decision: z.enum(["approved", "rejected", "cancelled"]),
  reason: z.string().trim().max(500).optional().default(""),
  interestRatePct: z.coerce.number().finite().min(0).max(100).optional(),
  underwritingNotes: z.string().trim().max(2000).optional().default(""),
});

export const loanDisburseSchema = z.object({
  interestRatePct: z.coerce.number().finite().min(0).max(100).optional(),
  notes: z.string().trim().max(2000).optional().default(""),
});

export const ticketAssignSchema = z.object({
  assigneeId: z.string().trim().nullable(),
  status: z.enum(["open", "pending", "resolved", "closed"]).optional(),
  priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
});

export const ticketReplySchema = z.object({
  body: z.string().trim().min(1).max(5000),
  internal: z.coerce.boolean().default(false),
});

export const cannedReplySchema = z.object({
  id: z.string().trim().min(1).optional(),
  title: z.string().trim().min(2).max(120),
  body: z.string().trim().min(2).max(5000),
});

export const cmsSectionSchema = z.object({
  key: z.string().trim().min(1).max(80),
  locale: z.enum(["en", "et"]).default("en"),
  title: z.string().trim().max(200).default(""),
  body: z.string().trim().max(20000).default(""),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  published: z.coerce.boolean().default(true),
});

export const legalDocumentSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  locale: z.enum(["en", "et"]).default("en"),
  title: z.string().trim().min(1).max(200),
  content: z.string().max(50000).default(""),
  version: z.string().trim().max(20).default("1.0"),
  published: z.coerce.boolean().default(true),
});

export const settingsBulkSchema = z.object({
  values: z.record(z.string().trim().max(100), z.string().max(20000)),
});

export const referralTierSchema = z.object({
  tiers: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(40),
        min: z.coerce.number().int().min(0).max(1000000),
        rate: z.coerce.number().finite().min(0).max(100),
      }),
    )
    .min(1)
    .max(12),
});

export const reportQuerySchema = z.object({
  from: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  type: z.string().trim().max(60).optional(),
});

/* --------------------------- per-user demo controls --------------------------- */

export const userControlsUpdateSchema = z.object({
  upgradeSignal: z.boolean().optional(),
  upgradePlan: z.boolean().optional(),
  signalStrength: z.coerce.number().int().min(0).max(100).optional(),
  tradesRequiredForWithdrawal: z.coerce.number().int().min(0).max(1000).optional(),
  withdrawalCode: z
    .union([z.string().trim().regex(/^\d{6}$/, "Enter a 6-digit code"), z.literal("")])
    .nullable()
    .optional(),
});

export const adminDemoTradeSchema = z.object({
  symbol: z.string().trim().min(1).max(30),
  direction: z.enum(["buy", "sell"]),
  amount: z.coerce.number().finite().positive().min(10).max(25_000),
  leverage: z.coerce.number().int().min(1).max(100).default(1),
  durationSeconds: z.coerce
    .number()
    .int()
    .refine((v) => [60, 300, 900, 1800, 3600].includes(v), "Select a valid duration"),
  outcome: z.enum(["win", "loss"]),
});

export const adminPlanHistorySchema = z.object({
  planId: z.string().trim().min(1, "Select a plan"),
  amount: z.coerce.number().finite().positive().min(1).max(5_000_000),
  durationDays: z.coerce.number().int().min(1).max(3650).optional(),
  status: z.enum(["active", "matured"]).default("active"),
  note: z.string().trim().max(500).optional().default(""),
});

export const adminReferralSchema = z.object({
  referrer: z.string().trim().min(3, "Enter a referrer ID, email or referral code").max(120),
  bonus: z.coerce.number().finite().positive().min(1).max(1_000_000),
  note: z.string().trim().max(500).optional().default(""),
});

export const clearAccountSchema = z.object({
  confirmation: z.literal("CLEAR"),
});

export const deleteUserSchema = z.object({
  confirmation: z.literal("DELETE"),
});

/** Extends the client withdrawal schema without changing its existing contract. */
export const withdrawalWithCodeSchema = withdrawalRequestSchema.extend({
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit admin code").optional(),
});

export const cancelWithdrawalSchema = z.object({
  reason: z.string().trim().max(500).optional().default(""),
});
