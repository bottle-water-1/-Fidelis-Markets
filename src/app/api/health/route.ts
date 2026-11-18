import { NextResponse, type NextRequest } from "next/server";
import { databaseHealth, getDb, isDemoMode, platformStatus, queryRows } from "@/lib/db";
import { getSessionUser } from "@/lib/auth/session";
import { ledgerStats } from "@/lib/ledger";
import { pendingMigrationFiles } from "@/db/migrate";
import { providers } from "@/lib/providers";
import { config } from "@/lib/config";
import { increment, observeDuration, observabilitySnapshot } from "@/lib/observability";
import { sql } from "drizzle-orm";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Check = {
  name: string;
  status: "ok" | "degraded" | "error";
  latencyMs: number;
  detail?: string;
};

// The demo deployment may use a remote pooled database where a single ping
// takes a couple of seconds. Keep generous headroom so concurrent health
// probes do not spuriously trip the timeout and report a false outage.
const CHECK_TIMEOUT_MS = 10_000;

async function timedCheck(
  name: string,
  critical: boolean,
  fn: () => Promise<{ detail?: string } | void>,
): Promise<Check> {
  const started = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error("check timed out")), CHECK_TIMEOUT_MS);
    });
    const result = (await Promise.race([fn(), timeout])) ?? {};
    return {
      name,
      status: "ok",
      latencyMs: Date.now() - started,
      ...(result.detail ? { detail: result.detail } : {}),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "check failed";
    return {
      name,
      status: critical ? "error" : "degraded",
      latencyMs: Date.now() - started,
      detail: message,
    };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function GET(request: NextRequest) {
  const requestId = request.headers.get("x-request-id") ?? "unknown";
  const started = Date.now();
  increment("health.requests", { probe: request.nextUrl.searchParams.get("probe") ?? "full" });

  if (config.liveMode && request.nextUrl.searchParams.get("probe") !== "live") {
    const supplied =
      request.headers.get("x-health-token") ?? request.nextUrl.searchParams.get("token");
    if (!config.healthProbeToken || supplied !== config.healthProbeToken) {
      return NextResponse.json(
        { error: "Not found" },
        { status: 404, headers: { "cache-control": "no-store" } },
      );
    }
  }

  if (request.nextUrl.searchParams.get("probe") === "live") {
    return NextResponse.json(
      {
        ok: true,
        status: "live",
        service: "fidelis-markets",
        requestId,
        time: new Date().toISOString(),
      },
      { headers: { "cache-control": "no-store" } },
    );
  }

  const db = await getDb();

  const [database, ledger, migrations, settings, storage] = await Promise.all([
    timedCheck("database", true, async () => {
      const result = await databaseHealth(db);
      if (!result.ok) throw new Error("database ping failed");
      return { detail: `ping ${result.latencyMs}ms` };
    }),
    timedCheck("ledger", true, async () => {
      const stats = await ledgerStats(db);
      if (stats.imbalanceCents !== 0) {
        throw new Error(`ledger imbalance ${stats.imbalanceCents} cents`);
      }
      return { detail: `${stats.transactions} balanced transactions` };
    }),
    timedCheck("migrations", true, async () => {
      const pending = await pendingMigrationFiles(db);
      if (pending.length) throw new Error(`pending: ${pending.join(", ")}`);
      return { detail: "all migrations applied" };
    }),
    timedCheck("settings", false, async () => {
      const [status, demoMode] = await Promise.all([platformStatus(db), isDemoMode(db)]);
      return { detail: `platform=${status}, demo=${demoMode}` };
    }),
    timedCheck("storage", false, async () => {
      const result = await providers().storage.health();
      if (!result.ok) return { detail: result.detail ?? `bucket ${result.bucket} unavailable` };
      return { detail: `bucket ${result.bucket} private and reachable` };
    }),
  ]);

  // Storage is optional in a demo deployment: surface it as degraded, not down.
  const checks = [database, ledger, migrations, settings, storage].map((check) =>
    check.name === "storage" && check.status === "error" ? { ...check, status: "degraded" as const } : check,
  );

  const criticalFailed = checks.some((check) => check.status === "error");
  const degraded = checks.some((check) => check.status === "degraded");
  const status = criticalFailed ? "unhealthy" : degraded ? "degraded" : "healthy";

  let authenticated = false;
  try {
    authenticated = Boolean(await getSessionUser());
  } catch {
    // Health must remain usable when session storage is unavailable.
  }

  const [versionRow] = await queryRows<{ version: string }>(
    db,
    sql`select current_setting('server_version') as version`,
  ).catch(() => []);

  const observability = observabilitySnapshot();
  const latencyMs = Date.now() - started;
  observeDuration("health.check.duration_ms", latencyMs, { status });

  return NextResponse.json(
    {
      ok: !criticalFailed,
      status,
      service: "fidelis-markets",
      requestId,
      time: new Date().toISOString(),
      latencyMs,
      version: versionRow?.version ?? "pglite",
      demoMode: (await isDemoMode(db).catch(() => true)),
      authenticated,
      checks,
      observability,
    },
    {
      status: criticalFailed ? 503 : 200,
      headers: { "cache-control": "no-store" },
    },
  );
}
