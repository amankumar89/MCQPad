import { isValidAttemptTimer } from "../../shared/attemptTimer.js";

export const BANK_SESSION = "mcqpad.bank.current.v1";

function isRecord(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

export function restoreBankAttempt(serialized) {
  try {
    const attempt = JSON.parse(serialized);
    if (
      !isRecord(attempt) ||
      attempt.stage !== "quiz" ||
      !isRecord(attempt.active) ||
      typeof attempt.active.name !== "string" ||
      !Array.isArray(attempt.active.bank?.subjects) ||
      !isRecord(attempt.quiz) ||
      !Array.isArray(attempt.quiz.questions) ||
      !attempt.quiz.questions.length ||
      !isRecord(attempt.quiz.answers) ||
      !isRecord(attempt.quiz.flags) ||
      !Number.isInteger(attempt.position) ||
      attempt.position < 1 ||
      attempt.position > attempt.quiz.questions.length ||
      !["English", "Hindi", "Both"].includes(attempt.language) ||
      !["Sequential", "Random"].includes(attempt.order) ||
      (attempt.timer != null && !isValidAttemptTimer(attempt.timer))
    )
      return null;
    return { ...attempt, timer: attempt.timer ?? null };
  } catch {
    return null;
  }
}

export function readBankAttempt() {
  try {
    return restoreBankAttempt(localStorage.getItem(BANK_SESSION));
  } catch {
    return null;
  }
}

export function bankResumeInfo(attempt) {
  if (!attempt) return null;
  return {
    mode: "bank",
    title: attempt.active.name || "Question Bank",
    progress: `Question ${attempt.position} / ${attempt.quiz.questions.length}`,
    detail: `${Object.keys(attempt.quiz.answers).length} answered`,
  };
}
