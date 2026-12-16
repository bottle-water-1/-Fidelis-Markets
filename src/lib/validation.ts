import { z } from "zod";
import { WITHDRAWAL_METHODS } from "@/lib/withdrawal-methods";

export const emailSchema = z
  .string()
  .trim()
  .min(3, "Email is required")
  .max(254)
  .email("Enter a valid email address")
  .transform((v) => v.toLowerCase());

export const passwordSchema = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password is too long")
  .regex(/[A-Z]/, "Password needs an uppercase letter")
  .regex(/[a-z]/, "Password needs a lowercase letter")
  .regex(/[0-9]/, "Password needs a number");

export const registerSchema = z.object({
  firstName: z.string().trim().min(2, "First name is required").max(60),
  lastName: z.string().trim().min(2, "Last name is required").max(60),
  email: emailSchema,
  password: passwordSchema,
  country: z.string().trim().min(2, "Country is required").max(80),
  acceptTerms: z.literal(true, { message: "You must accept the terms to continue" }),
});

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(128),
});

export const adminLoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password is required").max(128),
  code: z.string().trim().max(10).optional().default(""),
});

export const createStaffSchema = z.object({
  name: z.string().trim().min(2, "Name is required").max(80),
  email: emailSchema,
  role: z.enum([
    "super_admin",
    "compliance",
    "finance",
    "support",
    "marketing",
    "trading_risk",
    "auditor",
  ]),
  password: passwordSchema,
});

export const totpEnableSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit code from your authenticator app"),
});

export const totpDisableSchema = z.object({
  password: z.string().min(1, "Password is required"),
});

export const kycApplicationSchema = z.object({
  firstName: z.string().trim().min(2, "First name is required").max(80),
  lastName: z.string().trim().min(2, "Last name is required").max(80),
  email: emailSchema,
  phone: z.string().trim().min(6, "Enter a valid phone number").max(40),
  dob: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD for date of birth"),
  addressLine1: z.string().trim().min(4, "Street address is required").max(140),
  addressLine2: z.string().trim().max(140).optional().default(""),
  city: z.string().trim().min(2, "City is required").max(80),
  state: z.string().trim().max(80).optional().default(""),
  country: z.string().trim().min(2, "Country is required").max(80),
  nationality: z.string().trim().min(2, "Nationality is required").max(80),
  documentType: z.enum(["passport", "national_id", "drivers_license"]),
  socialHandle: z.string().trim().max(80).optional().default(""),
  confirmAccuracy: z.literal(true, {
    message: "Confirm that the information matches your documents.",
  }),
});

export const depositRequestSchema = z.object({
  method: z.enum(["usdt_trc20", "usdt_erc20", "bitcoin", "ethereum"]),
  amount: z.coerce
    .number()
    .finite()
    .min(10, "Minimum deposit is $10.00")
    .max(250000, "Maximum single deposit is $250,000.00"),
  note: z.string().trim().max(280).optional().default(""),
});

export const withdrawalRequestSchema = z.object({
  method: z.enum(WITHDRAWAL_METHODS),
  amount: z.coerce
    .number()
    .finite()
    .min(50, "Minimum withdrawal is $50.00")
    .max(250000, "Maximum single withdrawal is $250,000.00"),
  destination: z.string().trim().min(6, "Enter a valid payout destination").max(200),
});

export const withdrawalCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/, "Enter the 6-digit verification code"),
});

export const transferSchema = z.object({
  recipient: z.string().trim().min(3, "Enter a recipient email or username").max(120),
  amount: z.coerce
    .number()
    .finite()
    .min(50, "Minimum transfer is $50.00")
    .max(100000, "Maximum single transfer is $100,000.00"),
  note: z.string().trim().max(140).optional().default(""),
});

export const demoTradeSchema = z.object({
  symbol: z.string().trim().min(1).max(30),
  direction: z.enum(["buy", "sell"]),
  amount: z.coerce
    .number()
    .finite()
    .min(10, "Minimum trade amount is $10.00")
    .max(25000, "Maximum trade amount is $25,000.00"),
  leverage: z.coerce.number().int().min(1).max(100).default(1),
  durationSeconds: z.coerce
    .number()
    .int()
    .refine((v) => [60, 300, 900, 1800, 3600].includes(v), "Select a valid duration"),
});

export const copySubscribeSchema = z.object({
  leaderId: z.string().trim().min(1),
  amount: z.coerce.number().finite().min(100, "Minimum allocation is $100.00").max(500000),
});

export const botSubscribeSchema = z.object({
  productId: z.string().trim().min(1),
  amount: z.coerce.number().finite().min(0).max(1000000).default(0),
});

export const planInvestSchema = z.object({
  planId: z.string().trim().min(1),
  amount: z.coerce.number().finite().min(10, "Enter a valid amount").max(5000000),
});

export const loanApplicationSchema = z.object({
  amount: z.coerce.number().finite().min(1000, "Minimum loan amount is $1,000.00").max(5000000),
  durationMonths: z.coerce.number().int().min(1).max(120),
  facilityType: z.string().trim().min(2).max(80),
  monthlyIncome: z.coerce.number().finite().min(0).max(10000000),
  purpose: z.string().trim().min(50, "Purpose must be at least 50 characters").max(1000),
  acceptTerms: z.literal(true, { message: "You must accept the terms" }),
});

export const supportTicketSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: emailSchema,
  subject: z.string().trim().min(3).max(160),
  message: z.string().trim().min(10).max(2000),
});

export const cmsPageSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(160),
  content: z.string().max(50000).default(""),
  published: z.coerce.boolean().default(true),
});

export const faqSchema = z.object({
  question: z.string().trim().min(5).max(300),
  answer: z.string().trim().min(5).max(5000),
  category: z.string().trim().min(1).max(60).default("general"),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  published: z.coerce.boolean().default(true),
});

export const reviewDecisionSchema = z.object({
  decision: z.enum(["approved", "rejected"]),
  reason: z.string().trim().max(500).optional().default(""),
});

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Invalid input";
}

export async function parseJson<T extends z.ZodTypeAny>(request: Request, schema: T) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return { ok: false as const, error: "Invalid JSON body" };
  }
  const result = schema.safeParse(body);
  if (!result.success) {
    return { ok: false as const, error: firstIssue(result.error) };
  }
  return { ok: true as const, data: result.data as z.infer<T> };
}

export function parseFormData<T extends z.ZodTypeAny>(formData: FormData, schema: T) {
  const raw: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    // Keep the last non-file value for a key; file inputs are read separately.
    if (typeof value === "string") raw[key] = value;
  }
  const result = schema.safeParse(raw);
  if (!result.success) {
    return { ok: false as const, error: firstIssue(result.error) };
  }
  return { ok: true as const, data: result.data as z.infer<T> };
}

export function moneyToCents(amount: number): number {
  return Math.round(amount * 100);
}
