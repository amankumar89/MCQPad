import { OPTIONS } from "../../../shared/questionBankConstants.js";

export const PRESETS = [10, 20, 30, 50, 100, 150, 200, 250, 300];
export { OPTIONS };
export const MAX_COUNT = 100000;
export const INITIAL = { count: "100", reward: "1", penalty: "0" };
export const SESSION = "mcqpad.current.v1";
export const ATTEMPT_HISTORY = "mcqpad.attempt-history.v1";
export const MAX_ATTEMPTS = 30;
export { format, scoreSession } from "../../shared/scoring.js";

export function markValue(raw) {
  if (!/^(?:\d+(?:\.\d+|\/[1-9]\d*)?|\.\d+)$/.test(raw)) return NaN;
  const [top, bottom = "1"] = String(raw).split("/");
  return Number(top) / Number(bottom);
}

export function isValidConfig({ count, reward, penalty }) {
  return (
    /^[1-9]\d*$/.test(count) &&
    Number(count) <= MAX_COUNT &&
    markValue(reward) > 0 &&
    markValue(reward) <= 10000 &&
    markValue(penalty) >= 0 &&
    markValue(penalty) <= 10000
  );
}

export function createSession(config) {
  const startedAt = Date.now();
  return {
    id: `${startedAt}-${Math.random().toString(36).slice(2)}`,
    startedAt,
    config,
    page: "practice",
    position: 1,
    answers: {},
    flags: {},
    key: "",
  };
}

export function restoreSession(serialized) {
  try {
    const s = JSON.parse(serialized);
    if (
      !s ||
      !isValidConfig(s.config) ||
      !["practice", "key", "results"].includes(s.page)
    )
      return null;
    const inBounds = (q) =>
      Number.isInteger(q) && q >= 1 && q <= Number(s.config.count);
    if (!inBounds(s.position) || typeof s.key !== "string") return null;
    for (const map of [s.answers, s.flags]) {
      if (
        !map ||
        typeof map !== "object" ||
        Array.isArray(map) ||
        Object.keys(map).some(
          (q) => String(Number(q)) !== q || !inBounds(Number(q)),
        )
      )
        return null;
    }
    if (
      !Object.values(s.answers).every((a) => OPTIONS.includes(a)) ||
      !Object.values(s.flags).every((a) => a === true)
    )
      return null;
    if (s.page === "results" && parseKey(s.key, Number(s.config.count)).error)
      s.page = "key";
    s.id = typeof s.id === "string" && s.id ? s.id : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    s.startedAt = Number.isFinite(s.startedAt) ? s.startedAt : Date.now();
    return s;
  } catch {
    return null;
  }
}

export function restoreAttemptHistory(serialized) {
  try {
    const entries = JSON.parse(serialized);
    if (!Array.isArray(entries)) return [];
    return entries.slice(0, MAX_ATTEMPTS).flatMap((entry) => {
      if (!entry || typeof entry !== "object" || !entry.sheet) return [];
      const sheet = restoreSession(JSON.stringify(entry.sheet));
      if (!sheet) return [];
      return [{
        id: sheet.id,
        startedAt: sheet.startedAt,
        updatedAt: Number.isFinite(entry.updatedAt) ? entry.updatedAt : sheet.startedAt,
        sheet,
      }];
    });
  } catch {
    return [];
  }
}

export function upsertAttemptHistory(history, sheet, updatedAt = Date.now()) {
  if (!sheet) return history;
  const attempt = {
    id: sheet.id,
    startedAt: sheet.startedAt,
    updatedAt,
    sheet: { ...sheet },
  };
  return [
    attempt,
    ...history.filter((entry) => entry.id !== attempt.id),
  ].slice(0, MAX_ATTEMPTS);
}

export function practiceAction(s, action) {
  const pos = s.position;
  const change = { ...s };
  const move = (q) => Math.min(+s.config.count, Math.max(1, q));
  switch (action) {
    case "next":
      change.position = move(pos + 1);
      break;
    case "previous":
      change.position = move(pos - 1);
      break;
    case "clear":
      change.answers = { ...s.answers };
      delete change.answers[pos];
      break;
    case "flag":
      change.flags = { ...s.flags };
      if (s.flags[pos]) delete change.flags[pos];
      else change.flags[pos] = true;
      break;
    default:
      if (OPTIONS.includes(action)) {
        change.answers = { ...s.answers, [pos]: action };
        change.position = move(pos + 1);
      } else if (Number.isInteger(action)) change.position = move(action);
  }
  return change;
}

// A numbered key maps by question ID. Never sort or compact a partial key.
export function parseKey(input, count) {
  const raw = input.trim().toUpperCase();
  const invalid = (error, found = 0) => ({ error, found });
  if (!raw) return invalid("Paste your answer key first.");
  if (/(^|[,;])\s*[,;]|[,;]$/.test(raw))
    return invalid("An entry is empty. Check the separators in your key.");
  if (!/\d/.test(raw)) {
    const letters = raw.replace(/[\s,;]+/g, "");
    const bad = letters.match(/[^A-D]/u);
    if (bad)
      return invalid(
        "Invalid option “" +
          bad[0] +
          "” at answer " +
          (bad.index + 1) +
          ". Use A, B, C or D.",
      );
    if (letters.length !== count)
      return invalid(
        "Found " +
          letters.length +
          " of " +
          count +
          " answers. " +
          (letters.length < count
            ? "Add the missing answers."
            : "Remove the extra answers."),
        letters.length,
      );
    return { answers: letters.split(""), found: count };
  }

  const answers = new Array(count);
  const pair = /(\d+)(?:\s*[.\-–—:)=]\s*|\s+)\(?([A-Z])\)?(?=$|[\s,;])/y;
  const separator = /[\s,;]+/y;
  let cursor = 0,
    found = 0;
  while (cursor < raw.length) {
    pair.lastIndex = cursor;
    const m = pair.exec(raw);
    if (!m)
      return invalid(
        "Check the entry near “" +
          raw.slice(cursor, cursor + 14) +
          "”. Use one numbered answer per question, like 1. A or 1-A.",
        found,
      );
    const q = Number(m[1]);
    if (q < 1 || q > count)
      return invalid(
        "Question " + q + " is outside the range 1–" + count + ".",
        found,
      );
    if (!OPTIONS.includes(m[2]))
      return invalid(
        "Invalid option at question " + q + ". Use A, B, C or D.",
        found,
      );
    if (answers[q - 1])
      return invalid(
        "Question " + q + " appears more than once. Remove the duplicate.",
        found,
      );
    answers[q - 1] = m[2];
    found++;
    separator.lastIndex = pair.lastIndex;
    cursor = separator.test(raw) ? separator.lastIndex : pair.lastIndex;
  }
  if (found !== count) {
    const missing = [];
    for (let i = 0; i < count && missing.length < 6; i++)
      if (!answers[i]) missing.push(i + 1);
    return invalid(
      "Missing " +
        (count - found === 1 ? "question " : "questions ") +
        missing.join(", ") +
        (count - found > missing.length ? "…" : ".") +
        " Add an answer for every question.",
      found,
    );
  }
  return { answers, found };
}

