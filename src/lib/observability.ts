import crypto from "node:crypto";
import { logger } from "@/lib/logger";

/**
 * Small dependency-free observability layer: in-process counters, duration
 * histograms, an error ring buffer and derived alerts. Structured logs are
 * emitted through `logger`, so an external collector can replace the in-memory
 * sink without changing call sites.
 */

type Labels = Record<string, string | number | boolean>;

type CounterSeries = {
  name: string;
  labels: Labels;
  value: number;
  updatedAt: string;
};

type HistogramSeries = {
  name: string;
  labels: Labels;
  count: number;
  sum: number;
  min: number;
  max: number;
  samples: number[];
  updatedAt: string;
};

type ErrorRecord = {
  id: string;
  message: string;
  name: string;
  context: Record<string, unknown>;
  at: string;
};

type Alert = {
  id: string;
  severity: "warning" | "critical";
  message: string;
  value: number;
  threshold: number;
};

type State = {
  counters: Map<string, CounterSeries>;
  histograms: Map<string, HistogramSeries>;
  errors: ErrorRecord[];
  installed: boolean;
};

const globalState = globalThis as unknown as { __fmObservability?: State };
const state: State = (globalState.__fmObservability ??= {
  counters: new Map(),
  histograms: new Map(),
  errors: [],
  installed: false,
});

const MAX_SERIES = 500;
const MAX_SAMPLES = 200;
const MAX_ERRORS = 100;

function seriesKey(name: string, labels: Labels): string {
  const suffix = Object.keys(labels)
    .sort()
    .map((key) => `${key}=${String(labels[key])}`)
    .join(",");
  return suffix ? `${name}{${suffix}}` : name;
}

function cap<T>(map: Map<string, T>) {
  if (map.size <= MAX_SERIES) return;
  const excess = map.size - MAX_SERIES;
  let removed = 0;
  for (const key of map.keys()) {
    map.delete(key);
    removed += 1;
    if (removed >= excess) break;
  }
}

export function newRequestId(): string {
  return globalThis.crypto?.randomUUID?.() ?? crypto.randomUUID();
}

/** Increments a named counter. Use low-cardinality labels only. */
export function increment(name: string, labels: Labels = {}, by = 1): void {
  const key = seriesKey(name, labels);
  const existing = state.counters.get(key);
  if (existing) {
    existing.value += by;
    existing.updatedAt = new Date().toISOString();
  } else {
    state.counters.set(key, {
      name,
      labels,
      value: by,
      updatedAt: new Date().toISOString(),
    });
    cap(state.counters);
  }
}

/** Records a duration in milliseconds for latency histograms and p95 alerts. */
export function observeDuration(name: string, durationMs: number, labels: Labels = {}): void {
  const value = Number.isFinite(durationMs) && durationMs >= 0 ? durationMs : 0;
  const key = seriesKey(name, labels);
  const existing = state.histograms.get(key);
  if (existing) {
    existing.count += 1;
    existing.sum += value;
    existing.min = Math.min(existing.min, value);
    existing.max = Math.max(existing.max, value);
    existing.samples.push(value);
    if (existing.samples.length > MAX_SAMPLES) existing.samples.shift();
    existing.updatedAt = new Date().toISOString();
  } else {
    state.histograms.set(key, {
      name,
      labels,
      count: 1,
      sum: value,
      min: value,
      max: value,
      samples: [value],
      updatedAt: new Date().toISOString(),
    });
    cap(state.histograms);
  }
}

/** Records an exception and emits a structured error log for error tracking. */
export function recordError(error: unknown, context: Record<string, unknown> = {}): string {
  const record: ErrorRecord = {
    id: crypto.randomUUID(),
    name: error instanceof Error ? error.name : "Error",
    message: error instanceof Error ? error.message : String(error),
    context,
    at: new Date().toISOString(),
  };
  state.errors.unshift(record);
  if (state.errors.length > MAX_ERRORS) state.errors.length = MAX_ERRORS;
  increment("errors.total", { name: record.name }, 1);
  logger.error("observability.error", {
    errorId: record.id,
    errorName: record.name,
    error: record.message,
    context,
  });
  return record.id;
}

/** Registers process-level handlers once so unhandled failures are observable. */
export function installProcessErrorTracking(): void {
  if (state.installed) return;
  state.installed = true;

  process.on("uncaughtException", (error) => {
    recordError(error, { source: "uncaughtException" });
  });
  process.on("unhandledRejection", (reason) => {
    recordError(reason, { source: "unhandledRejection" });
  });
}

function percentile(samples: number[], p: number): number {
  if (!samples.length) return 0;
  const sorted = [...samples].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Math.round(sorted[Math.max(0, index)] * 100) / 100;
}

export function checkAlerts(): Alert[] {
  const alerts: Alert[] = [];
  const errors = [...state.counters.values()]
    .filter((series) => series.name === "errors.total")
    .reduce((sum, series) => sum + series.value, 0);
  if (errors >= 10) {
    alerts.push({
      id: "elevated-error-rate",
      severity: "warning",
      message: "At least 10 errors were recorded in this process.",
      value: errors,
      threshold: 10,
    });
  }

  for (const series of state.histograms.values()) {
    if (!series.name.endsWith(".duration_ms")) continue;
    const p95 = percentile(series.samples, 95);
    if (series.count >= 10 && p95 > 1500) {
      alerts.push({
        id: `slow-${series.name}-${seriesKey("", series.labels)}`,
        severity: "warning",
        message: `${series.name} p95 latency exceeds 1500 ms.`,
        value: p95,
        threshold: 1500,
      });
    }
  }
  return alerts;
}

export function observabilitySnapshot() {
  return {
    counters: [...state.counters.values()].map((series) => ({ ...series, labels: { ...series.labels } })),
    histograms: [...state.histograms.values()].map((series) => ({
      name: series.name,
      labels: { ...series.labels },
      count: series.count,
      sum: Math.round(series.sum * 100) / 100,
      min: Math.round(series.min * 100) / 100,
      max: Math.round(series.max * 100) / 100,
      p95: percentile(series.samples, 95),
      updatedAt: series.updatedAt,
    })),
    recentErrors: state.errors.slice(0, 20),
    alerts: checkAlerts(),
  };
}

/** Test-only helper; keeps metrics deterministic between suites. */
export function resetObservability(): void {
  state.counters.clear();
  state.histograms.clear();
  state.errors.length = 0;
}
