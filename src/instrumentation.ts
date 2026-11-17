/**
 * Next.js instrumentation hook. Runs once per server process and installs
 * process-level error tracking. Provider-specific exporters (Sentry, OTLP, etc.)
 * can be initialised here later without changing application code.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { installProcessErrorTracking } = await import("@/lib/observability");
  installProcessErrorTracking();
}
