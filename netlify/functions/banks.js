import { EXAM_PRESETS } from "../../shared/questionBankConstants.js";
import {
  createBank,
  getExams,
  listBankSummaries,
  loadBank,
  saveExams,
} from "./lib/bankRepository.js";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function bankName(value) {
  if (typeof value !== "string") return null;
  const name = value.trim();
  if (
    !name ||
    name.length > 80 ||
    name === "." ||
    name === ".." ||
    !/^[\p{L}\p{N} _.-]+$/u.test(name)
  )
    return null;
  return name;
}

export default async function handler(request) {
  const { GITHUB_TOKEN: token, GITHUB_OWNER: owner, GITHUB_REPO: repo, GITHUB_BRANCH: branch } = process.env;
  if (!token || !owner || !repo || !branch)
    return json({ error: "Question Bank storage isn't ready yet. Please contact the site administrator." }, 503);

  try {
    if (request.method === "GET") {
      const url = new URL(request.url);
      const action = url.searchParams.get("action");
      if (action === "list") {
        const [banks, exams] = await Promise.all([
          listBankSummaries(owner, repo, branch, token),
          getExams(owner, repo, branch, token),
        ]);
        return json({ banks, exams });
      }
      if (action === "load") {
        const name = bankName(url.searchParams.get("name"));
        if (!name || name.toLowerCase() === "exams")
          return json({ error: "We couldn't find that bank name. Refresh the list and choose a saved bank." }, 400);
        return json({ bank: await loadBank(owner, repo, branch, token, name) });
      }
      return json({ error: "We couldn't complete that request. Please try again." }, 400);
    }

    if (request.method === "DELETE") {
      const url = new URL(request.url);
      if (url.searchParams.get("action") !== "exam")
        return json({ error: "We couldn't complete that request. Please try again." }, 400);
      const name = url.searchParams.get("name");
      if (!EXAM_PRESETS.includes(name))
        return json({ error: "Choose one of the available exams." }, 400);
      const exams = await getExams(owner, repo, branch, token);
      if (!exams.includes(name))
        return json({ error: "That exam has already been removed from the list." }, 404);
      const banks = await listBankSummaries(owner, repo, branch, token);
      if (banks.some((bank) => bank.category?.exam === name))
        return json({ error: "This exam still has saved question banks, so it can't be removed yet." }, 409);
      const remaining = exams.filter((exam) => exam !== name);
      await saveExams(owner, repo, branch, token, remaining);
      return json({ deleted: name, exams: remaining });
    }

    if (request.method === "POST") {
      const url = new URL(request.url);
      if (url.searchParams.get("action") === "restore-exams") {
        await saveExams(owner, repo, branch, token, EXAM_PRESETS);
        return json({ exams: EXAM_PRESETS });
      }
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "We couldn't read that upload. Please choose a valid JSON file and try again." }, 400);
      }
      const name = bankName(body?.name);
      if (!name)
        return json({ error: "Enter a bank name with up to 80 letters or numbers. Spaces, dots, underscores, and hyphens are also allowed." }, 400);
      if (!body.content || typeof body.content !== "object")
        return json({ error: "That file doesn't contain a question bank. Please choose a JSON bank and try again." }, 400);
      const exam = body.content.category?.exam;
      if (!EXAM_PRESETS.includes(exam))
        return json({ error: "Choose one of the six available exams before saving this bank." }, 400);
      const exams = await getExams(owner, repo, branch, token);
      if (!exams.includes(exam))
        return json({ error: "That exam is no longer available. Choose another exam and try again." }, 409);
      if (name.toLowerCase() === "exams")
        return json({ error: "That bank name is reserved. Choose a different name." }, 400);

      await createBank(owner, repo, branch, token, name, body.content);
      return json({ saved: true, name }, 201);
    }

    return json({ error: "We couldn't complete that request. Please try again." }, 405);
  } catch (error) {
    console.error("Question bank storage request failed:", error);
    const message = error.status
      ? error.message
      : "We couldn't reach Question Bank storage. Please try again later.";
    return json({ error: message }, error.status || 502);
  }
}
