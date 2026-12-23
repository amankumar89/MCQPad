export const TIMER_PRESETS = [10, 20, 30, 60, 120, 150, 180];
export const EXTENSION_OPTIONS = [1, 2, 5];
export const MAX_EXTENSION_MS = 5 * 60 * 1000;
const MINUTE_MS = 60 * 1000;

export function isValidTimerMinutes(value) {
  if (value === 0 || value === "0") return true;
  if (typeof value !== "number" && typeof value !== "string") return false;
  if (typeof value === "string" && !value.trim()) return false;
  const minutes = Number(value);
  return Number.isFinite(minutes) && minutes >= 1 &&
    Number.isFinite(minutes * MINUTE_MS);
}

export function createAttemptTimer(minutes, now = Date.now()) {
  if (!isValidTimerMinutes(minutes))
    throw new RangeError("Timer duration must be zero or at least one minute.");
  if (Number(minutes) === 0) return null;
  const endsAt = now + Number(minutes) * MINUTE_MS;
  if (!Number.isFinite(endsAt))
    throw new RangeError("Timer duration is too large.");
  return { endsAt, extensionMs: 0 };
}

export function isValidAttemptTimer(timer) {
  return !!timer &&
    typeof timer === "object" &&
    Number.isFinite(timer.endsAt) &&
    Number.isInteger(timer.extensionMs) &&
    timer.extensionMs >= 0 &&
    timer.extensionMs <= MAX_EXTENSION_MS;
}

export function remainingTimerMs(timer, now = Date.now()) {
  if (!isValidAttemptTimer(timer)) return null;
  return Math.max(0, timer.endsAt - now);
}

export function formatRemainingTime(milliseconds) {
  const totalSeconds = Math.ceil(Math.max(0, milliseconds) / 1000);
  const seconds = totalSeconds % 60;
  const totalMinutes = Math.floor(totalSeconds / 60);
  const minutes = totalMinutes % 60;
  const pad = (value) => String(value).padStart(2, "0");
  if (totalMinutes >= 60)
    return `${pad(Math.floor(totalMinutes / 60))}:${pad(minutes)}:${pad(seconds)}`;
  return `${pad(totalMinutes)}:${pad(seconds)}`;
}

export function canExtendAttemptTimer(timer, minutes) {
  return isValidAttemptTimer(timer) &&
    EXTENSION_OPTIONS.includes(minutes) &&
    timer.extensionMs + minutes * MINUTE_MS <= MAX_EXTENSION_MS;
}

export function extendAttemptTimer(timer, minutes, now = Date.now()) {
  if (!EXTENSION_OPTIONS.includes(minutes))
    throw new RangeError("Choose an extension of 1, 2, or 5 minutes.");
  if (!isValidAttemptTimer(timer))
    throw new TypeError("A valid active timer is required to extend time.");
  if (!canExtendAttemptTimer(timer, minutes))
    throw new RangeError("The maximum extension for this timeout is 5 minutes.");
  return {
    endsAt: now + minutes * MINUTE_MS,
    extensionMs: timer.extensionMs + minutes * MINUTE_MS,
  };
}
