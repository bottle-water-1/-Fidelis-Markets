import { test } from "node:test";
import assert from "node:assert/strict";
import { parseConfig } from "@/lib/config";

test("defaults to mock demo mode with the demo sink enabled", () => {
  const config = parseConfig({});
  assert.equal(config.nodeEnv, "development");
  assert.equal(config.providerMode, "mock");
  assert.equal(config.demoMode, true);
  assert.equal(config.liveMode, false);
  assert.equal(config.demoSinkEnabled, true);
  assert.equal(config.translationProxyEnabled, true);
});

test("accepts an explicit mock demo configuration", () => {
  const config = parseConfig({ NODE_ENV: "test", PROVIDER_MODE: "mock", DEMO_MODE: "true" });
  assert.equal(config.providerMode, "mock");
  assert.equal(config.demoMode, true);
  assert.equal(config.demoSinkEnabled, true);
});

test("treats empty optional strings as unset", () => {
  const config = parseConfig({
    PROVIDER_MODE: "mock",
    DATABASE_URL: "",
    HEALTH_PROBE_TOKEN: "",
  });
  assert.equal(config.databaseUrl, undefined);
  assert.equal(config.healthProbeToken, undefined);
});

test("accepts live configuration only with demo disabled and a database", () => {
  const databaseUrl = "postgresql://user:pass@localhost:5432/fidelis";
  const config = parseConfig({
    NODE_ENV: "production",
    PROVIDER_MODE: "live",
    DEMO_MODE: "false",
    DATABASE_URL: databaseUrl,
    HEALTH_PROBE_TOKEN: "probe-token",
  });
  assert.equal(config.providerMode, "live");
  assert.equal(config.liveMode, true);
  assert.equal(config.demoMode, false);
  assert.equal(config.demoSinkEnabled, false);
  assert.equal(config.databaseUrl, databaseUrl);
  assert.equal(config.healthProbeToken, "probe-token");
  assert.equal(config.translationProxyEnabled, false);
});

test("rejects live mode while demo mode is enabled", () => {
  assert.throws(
    () =>
      parseConfig({
        PROVIDER_MODE: "live",
        DEMO_MODE: "true",
        DATABASE_URL: "postgresql://user:pass@localhost:5432/fidelis",
      }),
    /DEMO_MODE must be false when PROVIDER_MODE=live/,
  );
});

test("mock mode requires demo mode", () => {
  assert.throws(
    () => parseConfig({ PROVIDER_MODE: "mock", DEMO_MODE: "false" }),
    /PROVIDER_MODE=mock requires DEMO_MODE=true/,
  );
});

test("live mode requires DATABASE_URL", () => {
  assert.throws(
    () => parseConfig({ PROVIDER_MODE: "live", DEMO_MODE: "false" }),
    /DATABASE_URL is required when PROVIDER_MODE=live/,
  );
});

test("rejects invalid mode and boolean values", () => {
  assert.throws(
    () => parseConfig({ PROVIDER_MODE: "sandbox" }),
    /Invalid application configuration/,
  );
  assert.throws(
    () => parseConfig({ DEMO_MODE: "sometimes" }),
    /DEMO_MODE must be true or false/,
  );
});
