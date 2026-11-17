/**
 * Minimal structured logger. Emits newline-delimited JSON on the server so log
 * aggregators can parse it without extra dependencies. Sensitive fields are
 * redacted by key name before emission.
 */
const REDACT = /^(password|passwordHash|token|tokenHash|secret|totpSecret|authorization|cookie|code)$/i;

export type LogLevel = "debug" | "info" | "warn" | "error";

function sanitize(value: unknown, depth = 0): unknown {
  if (depth > 4 || value == null) return value;
  if (Array.isArray(value)) return value.map((item) => sanitize(item, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      out[key] = REDACT.test(key) ? "[redacted]" : sanitize(item, depth + 1);
    }
    return out;
  }
  return value;
}

function emit(level: LogLevel, message: string, context?: Record<string, unknown>) {
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    service: "fidelis-markets",
    msg: message,
    ...(context ? { context: sanitize(context) } : {}),
  });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const logger = {
  debug: (msg: string, context?: Record<string, unknown>) => emit("debug", msg, context),
  info: (msg: string, context?: Record<string, unknown>) => emit("info", msg, context),
  warn: (msg: string, context?: Record<string, unknown>) => emit("warn", msg, context),
  error: (msg: string, context?: Record<string, unknown>) => emit("error", msg, context),
};

/** Wraps an async route/service block with start/finish/error timing logs. */
export async function withTiming<T>(
  operation: string,
  context: Record<string, unknown>,
  fn: () => Promise<T>,
): Promise<T> {
  const started = Date.now();
  const durationMs = () => Date.now() - started;
  try {
    const result = await fn();
    logger.info(`${operation}.complete`, { ...context, durationMs: durationMs() });
    const { observeDuration } = await import("@/lib/observability");
    observeDuration(`${operation}.duration_ms`, durationMs(), {
      status: "ok",
    });
    return result;
  } catch (error) {
    logger.error(`${operation}.failed`, {
      ...context,
      durationMs: durationMs(),
      error: error instanceof Error ? error.message : String(error),
    });
    const { observeDuration, recordError } = await import("@/lib/observability");
    observeDuration(`${operation}.duration_ms`, durationMs(), { status: "error" });
    recordError(error, { operation, ...context });
    throw error;
  }
}
