import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  checkAlerts,
  increment,
  newRequestId,
  observeDuration,
  observabilitySnapshot,
  recordError,
  resetObservability,
} from "@/lib/observability";

afterEach(() => resetObservability());

test("metrics aggregate by name and labels", () => {
  resetObservability();
  increment("requests.total", { route: "/dashboard" }, 2);
  increment("requests.total", { route: "/dashboard" }, 3);
  increment("requests.total", { route: "/ledger" }, 1);

  const snapshot = observabilitySnapshot();
  const dashboard = snapshot.counters.find((row) => row.labels.route === "/dashboard");
  const ledger = snapshot.counters.find((row) => row.labels.route === "/ledger");
  assert.equal(dashboard?.value, 5);
  assert.equal(ledger?.value, 1);
});

test("duration histograms expose p95 and latency alerts", () => {
  resetObservability();
  for (let i = 0; i < 10; i += 1) {
    observeDuration("api.duration_ms", i === 9 ? 2_000 : 100, { status: "ok" });
  }

  const snapshot = observabilitySnapshot();
  const histogram = snapshot.histograms.find((row) => row.name === "api.duration_ms");
  assert.equal(histogram?.count, 10);
  assert.equal(histogram?.max, 2_000);
  assert.ok((histogram?.p95 ?? 0) > 1_500);
  assert.ok(checkAlerts().some((alert) => alert.id.includes("api.duration_ms")));
});

test("errors are recorded in a bounded ring buffer and raise alerts", () => {
  resetObservability();
  const id = recordError(new Error("demo failure"), { operation: "test" });
  assert.match(id, /^[0-9a-f-]{36}$/);

  const snapshot = observabilitySnapshot();
  assert.equal(snapshot.recentErrors[0]?.id, id);
  assert.equal(snapshot.recentErrors[0]?.message, "demo failure");

  for (let i = 0; i < 9; i += 1) recordError(new Error(`failure ${i}`));
  assert.ok(checkAlerts().some((alert) => alert.id === "elevated-error-rate"));
  assert.match(newRequestId(), /^[0-9a-f-]{36}$/);
});
