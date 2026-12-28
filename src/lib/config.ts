import { z } from "zod";

/**
 * Validated runtime configuration. This module is intentionally free of
 * side effects beyond parsing so tests can exercise `parseConfig` directly.
 *
 * The default keeps the existing demo usable: mock providers + demo mode.
 * `PROVIDER_MODE=live` is fail-closed until real adapters are installed behind
 * `src/lib/providers/index.ts`.
 */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DEMO_MODE: z.string().trim().optional(),
  PROVIDER_MODE: z.enum(["mock", "live"]).default("mock"),
  DOCUMENT_STORAGE: z.enum(["auto", "local", "supabase"]).optional(),
  DATABASE_URL: z.string().trim().optional(),
  HEALTH_PROBE_TOKEN: z.string().trim().optional(),
  APP_NAME: z.string().trim().min(1).default("Fidelis Markets"),
});

export type AppConfig = {
  nodeEnv: "development" | "test" | "production";
  demoMode: boolean;
  providerMode: "mock" | "live";
  liveMode: boolean;
  documentStorage: "local" | "supabase";
  /** True only when mock providers are deliberately exposing demo tokens/codes. */
  demoSinkEnabled: boolean;
  databaseUrl?: string;
  /** Full health probes are disabled in live mode unless this token is supplied. */
  healthProbeToken?: string;
  /** Live mode never forwards arbitrary UI text to a public translation proxy. */
  translationProxyEnabled: boolean;
  appName: string;
};

function parseBoolean(name: string, value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === "") return fallback;
  const normalized = value.toLowerCase();
  if (["true", "1", "yes"].includes(normalized)) return true;
  if (["false", "0", "no"].includes(normalized)) return false;
  throw new Error(`${name} must be true or false, received "${value}"`);
}

function resolveDocumentStorage(
  env: Record<string, string | undefined>,
  setting: "auto" | "local" | "supabase" | undefined,
  liveMode: boolean,
): "local" | "supabase" {
  if (liveMode || setting === "supabase") return "supabase";
  if (setting === "local") return "local";
  const vercel = env.VERCEL === "1" || env.VERCEL === "true";
  const netlify =
    env.NETLIFY === "true" ||
    env.NETLIFY === "1" ||
    env.CONTEXT === "production" ||
    env.CONTEXT === "deploy-preview" ||
    env.CONTEXT === "branch-deploy";
  const lambda = Boolean(
    env.AWS_LAMBDA_FUNCTION_NAME || env.AWS_EXECUTION_ENV || env.LAMBDA_TASK_ROOT,
  );
  return vercel || netlify || lambda ? "supabase" : "local";
}

export function parseConfig(env: Record<string, string | undefined> = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new Error(`Invalid application configuration: ${issue?.message ?? "unknown error"}`);
  }

  const raw = parsed.data;
  const demoMode = parseBoolean("DEMO_MODE", raw.DEMO_MODE, true);
  const liveMode = raw.PROVIDER_MODE === "live";
  const databaseUrl = raw.DATABASE_URL || undefined;
  const healthProbeToken = raw.HEALTH_PROBE_TOKEN || undefined;

  if (liveMode && demoMode) {
    throw new Error("DEMO_MODE must be false when PROVIDER_MODE=live");
  }
  if (!liveMode && !demoMode) {
    throw new Error("PROVIDER_MODE=mock requires DEMO_MODE=true");
  }
  if (liveMode && !databaseUrl) {
    throw new Error("DATABASE_URL is required when PROVIDER_MODE=live");
  }

  return {
    nodeEnv: raw.NODE_ENV,
    demoMode,
    providerMode: raw.PROVIDER_MODE,
    liveMode,
    documentStorage: resolveDocumentStorage(env, raw.DOCUMENT_STORAGE, liveMode),
    demoSinkEnabled: !liveMode && demoMode,
    databaseUrl,
    healthProbeToken,
    translationProxyEnabled: !liveMode,
    appName: raw.APP_NAME,
  };
}

export const config = parseConfig();
