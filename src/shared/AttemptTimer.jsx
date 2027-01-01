import { useEffect, useRef, useState } from "react";
import {
  canExtendAttemptTimer,
  EXTENSION_OPTIONS,
  extendAttemptTimer,
  formatRemainingTime,
  isValidAttemptTimer,
  isValidTimerMinutes,
  remainingTimerMs,
  TIMER_PRESETS,
} from "./attemptTimer.js";
import { TailwindElement } from './styles/tailwindComponents.js'

export function useAttemptTimer(timer, onTimerChange, paused = false) {
  const [now, setNow] = useState(Date.now);
  const valid = isValidAttemptTimer(timer);
  const remainingMs = valid ? remainingTimerMs(timer, now) : null;
  const expired = valid && remainingMs === 0 && !paused;

  useEffect(() => {
    setNow(Date.now());
    if (!valid || paused || timer.endsAt <= Date.now()) return undefined;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [paused, timer?.endsAt, valid]);

  useEffect(() => {
    if (expired && timer.extensionMs > 0)
      onTimerChange({ ...timer, extensionMs: 0 });
  }, [expired, onTimerChange, timer]);

  return { remainingMs, expired };
}

export function TimerSelector({ value, onChange, showError = false, id = "attempt-timer" }) {
  const preset = value === 0 || value === "0" ||
    (TIMER_PRESETS.includes(Number(value)) && value !== "");
  const custom = !preset;
  const valid = isValidTimerMinutes(value);
  const errorId = `${id}-error`;
  return <div className="timer-selector">
    <label htmlFor={id}>Timer (Optional)</label>
    <select
      id={id}
      value={custom ? "custom" : String(value ?? 0)}
      aria-describedby={showError && !valid ? errorId : undefined}
      aria-invalid={showError && !valid}
      onChange={(event) => {
        const selected = event.target.value;
        if (selected === "custom") {
          if (!custom) onChange("");
        } else onChange(Number(selected));
      }}
    >
      <option value="0">Off / No Timer</option>
      {TIMER_PRESETS.map((minutes) =>
        <option key={minutes} value={minutes}>{minutes} min</option>,
      )}
      <option value="custom">Custom</option>
    </select>
    {custom && <input
      type="number"
      min="1"
      step="any"
      inputMode="numeric"
      aria-label="Custom timer duration in minutes"
      aria-describedby={showError && !valid ? errorId : undefined}
      aria-invalid={showError && !valid}
      placeholder="Enter minutes (minimum 1)"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />}
    {showError && !valid && <p className="error" id={errorId} role="alert">
      Enter a number of minutes greater than or equal to 1.
    </p>}
  </div>;
}

export function TimerDisplay({ remainingMs }) {
  if (remainingMs === null) return null;
  const warning = remainingMs < 5 * 60 * 1000;
  const formatted = formatRemainingTime(remainingMs);
  return <output
    className={`attempt-timer${warning ? " attempt-timer-warning" : ""}`}
    aria-label={`Time remaining: ${formatted}`}
    aria-live="off"
  >{formatted}</output>;
}

export function TimeoutModal({ timer, onTimerChange, onSubmit }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return undefined;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return <dialog
    className="timeout-dialog"
    ref={ref}
    aria-labelledby="timeout-title"
    aria-describedby="timeout-description"
    onCancel={(event) => event.preventDefault()}
  >
    <div className="modal-inner">
      <h2 id="timeout-title">Time is up</h2>
      <p id="timeout-description">Your attempt is paused. Extend the timer by up to 5 minutes or submit your attempt now.</p>
      <div className="timeout-extensions" role="group" aria-label="Extend time">
        {EXTENSION_OPTIONS.map((minutes) => (
          <button
            className="secondary"
            type="button"
            key={minutes}
            disabled={!canExtendAttemptTimer(timer, minutes)}
            onClick={() => onTimerChange(extendAttemptTimer(timer, minutes))}
          >+{minutes} min</button>
        ))}
      </div>
      <TailwindElement as="button" $variant="fullWidth" className="primary" type="button" onClick={onSubmit}>
        Submit Attempt
      </TailwindElement>
    </div>
  </dialog>;
}
