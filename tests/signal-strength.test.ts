import { test } from "node:test";
import assert from "node:assert/strict";
import { signalStrengthInfo, SIGNAL_STRENGTH_TICKS } from "@/lib/signal-strength";

test("signal strength maps every boundary to the documented level", () => {
  const expected = [
    [0, "Weak", "rose"],
    [24, "Weak", "rose"],
    [25, "Moderate", "gold"],
    [49, "Moderate", "gold"],
    [50, "Good", "brand"],
    [74, "Good", "brand"],
    [75, "Strong", "teal"],
    [100, "Strong", "teal"],
  ] as const;

  for (const [value, level, tone] of expected) {
    const info = signalStrengthInfo(value);
    assert.equal(info.level, level, `value ${value}`);
    assert.equal(info.tone, tone, `value ${value}`);
    assert.equal(info.value, value);
    assert.equal(typeof info.message, "string");
    assert.ok(info.message.length > 0);
  }
});

test("signal strength clamps invalid values and exposes the four tick labels", () => {
  assert.equal(signalStrengthInfo(-20).value, 0);
  assert.equal(signalStrengthInfo(140).value, 100);
  assert.equal(signalStrengthInfo(Number.NaN).level, "Weak");
  assert.deepEqual(
    SIGNAL_STRENGTH_TICKS.map((tick) => `${tick.value}% ${tick.label}`),
    ["0% Weak", "25% Moderate", "50% Good", "75% Strong"],
  );
});

test("each signal strength level has a distinct one-line message", () => {
  const messages = [0, 25, 50, 75].map((value) => signalStrengthInfo(value).message);
  assert.equal(new Set(messages).size, 4);
  assert.ok(messages.every((message) => !message.includes("\n")));
});
