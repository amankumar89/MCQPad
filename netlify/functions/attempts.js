import { restoreSession } from "../../src/features/practice/model.js";
import {
  createAttempt,
  clearAttempts,
  deleteAttempt,
  isAttemptId,
  listAttempts,
  loadAttempt,
  updateAttempt,
} from "./lib/attemptRepository.js";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function practiceSheet(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const restored = restoreSession(JSON.stringify(value));
  if (!restored) return null;
  return {
    config: restored.config,
    page: restored.page,
    position: restored.position,
    answers: restored.answers,
    flags: restored.flags,
    key: restored.key,
  };
}

function bankAttempt(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
    typeof value.title !== "string" || !value.title.trim() ||
    !["English", "Hindi", "Both"].includes(value.language) ||
    !value.quiz || typeof value.quiz !== "object" || Array.isArray(value.quiz) ||
    !Array.isArray(value.quiz.questions) || !value.quiz.questions.length ||
    !value.quiz.answers || typeof value.quiz.answers !== "object" ||
    Array.isArray(value.quiz.answers) ||
    !value.quiz.flags || typeof value.quiz.flags !== "object" ||
    Array.isArray(value.quiz.flags))
    return null;

  const validText = (text) => typeof text === "string" ||
    (!!text && typeof text === "object" && !Array.isArray(text) &&
      Object.values(text).every((part) => typeof part === "string"));
  const questions = value.quiz.questions.map((question) => {
    if (!question || typeof question !== "object" || Array.isArray(question) ||
      typeof question.id !== "string" || typeof question.label !== "string" ||
      !validText(question.text) || !["A", "B", "C", "D"].includes(question.answer) ||
      !Array.isArray(question.options) || question.options.length < 2 ||
      question.options.length > 4)
      return null;
    const options = question.options.map((option) => (
      option && typeof option.key === "string" &&
      ["A", "B", "C", "D"].includes(option.key) && validText(option.text)
        ? { key: option.key, text: option.text }
        : null
    ));
    if (options.some((option) => !option) ||
      new Set(options.map((option) => option.key)).size !== options.length ||
      !options.some((option) => option.key === question.answer))
      return null;
    if (question.explanation !== undefined && !validText(question.explanation))
      return null;
    return {
      id: question.id,
      label: question.label,
      text: question.text,
      options,
      answer: question.answer,
      ...(question.explanation === undefined ? {} : { explanation: question.explanation }),
    };
  });
  if (questions.some((question) => !question)) return null;

  const validQuestionMap = (map, predicate) =>
    Object.entries(map).every(([number, answer]) =>
      /^[1-9]\d*$/.test(number) && Number(number) <= questions.length &&
      predicate(answer, questions[Number(number) - 1]),
    );
  if (!validQuestionMap(value.quiz.answers, (answer, question) =>
    typeof answer === "string" && question.options.some((option) => option.key === answer),
  ) || !validQuestionMap(value.quiz.flags, (flag) => flag === true))
    return null;

  return {
    type: "bank",
    title: value.title,
    language: value.language,
    quiz: {
      questions,
      answers: value.quiz.answers,
      flags: value.quiz.flags,
    },
  };
}

export default async function handler(request) {
  const {
    GITHUB_TOKEN: token,
    GITHUB_OWNER: owner,
    GITHUB_REPO: repo,
    GITHUB_BRANCH: branch,
  } = process.env;
  if (!token || !owner || !repo || !branch)
    return json({ error: "Attempt History storage isn't ready yet. Please contact the site administrator." }, 503);

  try {
    const url = new URL(request.url);
    if (request.method === "GET") {
      if (url.searchParams.get("action") === "list")
        return json({ attempts: await listAttempts(owner, repo, branch, token) });
      if (url.searchParams.get("action") === "load") {
        const id = url.searchParams.get("id");
        if (!isAttemptId(id))
          return json({ error: "Choose a valid saved attempt." }, 400);
        const sheet = await loadAttempt(owner, repo, branch, token, id);
        if (sheet?.type === "bank") {
          const valid = bankAttempt(sheet);
          if (!valid)
            return json({ error: "That saved question-bank attempt can't be opened because its data is invalid." }, 502);
          return json({ id, bankAttempt: valid });
        }
        const valid = practiceSheet(sheet);
        if (!valid)
          return json({ error: "That saved attempt can't be opened because its data is invalid." }, 502);
        return json({ id, sheet: valid });
      }
      return json({ error: "We couldn't complete that request. Please try again." }, 400);
    }

    if (request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "We couldn't read that attempt. Please try again." }, 400);
      }
      if (body?.bankAttempt !== undefined) {
        const attempt = bankAttempt(body.bankAttempt);
        if (!attempt)
          return json({ error: "That question-bank attempt is invalid. Please finish the quiz and try again." }, 400);
        const id = await createAttempt(owner, repo, branch, token, attempt);
        return json({ id }, 201);
      }
      if (body?.sheet === undefined)
        return json({ error: "We couldn't read that attempt. Please try again." }, 400);
      const sheet = practiceSheet(body?.sheet);
      if (!sheet)
        return json({ error: "That practice attempt is invalid. Please return to the answer sheet and try again." }, 400);
      const id = await createAttempt(owner, repo, branch, token, sheet);
      return json({ id }, 201);
    }

    if (request.method === "PUT") {
      const id = url.searchParams.get("id");
      if (!isAttemptId(id))
        return json({ error: "Choose a valid saved attempt." }, 400);
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "We couldn't read that attempt. Please try again." }, 400);
      }
      const sheet = practiceSheet(body?.sheet);
      if (!sheet)
        return json({ error: "That practice attempt is invalid. Please return to the answer sheet and try again." }, 400);
      await updateAttempt(owner, repo, branch, token, id, sheet);
      return json({ id });
    }

    if (request.method === "DELETE") {
      if (url.searchParams.get("action") === "clear") {
        const deleted = await clearAttempts(owner, repo, branch, token);
        return json({ deleted });
      }
      const id = url.searchParams.get("id");
      if (!isAttemptId(id))
        return json({ error: "Choose a valid saved attempt." }, 400);
      await deleteAttempt(owner, repo, branch, token, id);
      return json({ id });
    }

    return json({ error: "We couldn't complete that request. Please try again." }, 405);
  } catch (error) {
    console.error("Attempt History storage request failed:", error);
    return json({
      error: error.status
        ? error.message
        : "We couldn't reach Attempt History storage. Please try again later.",
    }, error.status || 502);
  }
}
