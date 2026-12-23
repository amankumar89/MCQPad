import { test } from "node:test";
import assert from "node:assert/strict";
import {
  canExtendAttemptTimer,
  createAttemptTimer,
  extendAttemptTimer,
  formatRemainingTime,
  isValidTimerMinutes,
  MAX_EXTENSION_MS,
} from "../../src/shared/attemptTimer.js";
import { INITIAL, createSession, restoreSession } from "../../src/features/practice/model.js";
import { restoreBankAttempt } from "../../src/features/bank/session.js";

test("formats countdowns as MM:SS or HH:MM:SS", () => {
  assert.equal(formatRemainingTime(0), "00:00");
  assert.equal(formatRemainingTime(1), "00:01");
  assert.equal(formatRemainingTime(59_000), "00:59");
  assert.equal(formatRemainingTime(60_000), "01:00");
  assert.equal(formatRemainingTime(3_661_000), "01:01:01");
});

test("validates custom timer durations as numeric minutes greater than or equal to 1", () => {
  for (const value of [0, "0", 1, "1", "01", "1.5", "25"]) assert.equal(isValidTimerMinutes(value), true);
  for (const value of ["", "0.5", "-1", "1e999", NaN, Infinity, null])
    assert.equal(isValidTimerMinutes(value), false);
});

test("allows only 1, 2, or 5 minute extensions up to 5 minutes total", () => {
  const now = 1_000_000;
  for (const minutes of [1, 2, 5]) {
    const timer = createAttemptTimer(minutes, now);
    const expired = { ...timer, endsAt: now, extensionMs: 0 };
    const extended = extendAttemptTimer(expired, minutes, now);
    assert.equal(extended.endsAt, now + minutes * 60_000);
    assert.equal(extended.extensionMs, minutes * 60_000);
    assert.equal(canExtendAttemptTimer(extended, 1), minutes < 5);
  }

  const oneMinute = extendAttemptTimer({ endsAt: now, extensionMs: 0 }, 1, now);
  const threeMinutes = extendAttemptTimer({ ...oneMinute, endsAt: now }, 2, now);
  const capped = extendAttemptTimer({ ...threeMinutes, endsAt: now }, 2, now);
  assert.equal(capped.extensionMs, MAX_EXTENSION_MS);
  assert.equal([1, 2, 5].some((minutes) => canExtendAttemptTimer(capped, minutes)), false);
  assert.throws(() => extendAttemptTimer(capped, 1, now), RangeError);
});

test("restores OMR and Question Bank attempts with their exact timer end timestamp", () => {
  const endsAt = 1_800_000_000_000;
  const omr = createSession({ ...INITIAL, count: "2", timerMinutes: 10 });
  omr.timer = { endsAt, extensionMs: 120_000 };
  assert.deepEqual(restoreSession(JSON.stringify(omr)).timer, omr.timer);

  const bankAttempt = {
    stage: "quiz",
    active: {
      name: "Sample Bank",
      bank: { subjects: [] },
    },
    quiz: { questions: [{ id: "q1" }], answers: {}, flags: {} },
    position: 1,
    language: "English",
    order: "Sequential",
    timer: { endsAt, extensionMs: 0 },
  };
  assert.deepEqual(
    restoreBankAttempt(JSON.stringify(bankAttempt)).timer,
    bankAttempt.timer,
  );
});
