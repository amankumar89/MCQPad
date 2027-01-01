import { EXAM_PRESETS } from "../../shared/questionBankConstants.js";
import {
  createBank,
  appendQuestionTopic,
  getExams,
  listBankSummaries,
  loadBank,
  previewBank,
  removeExam,
  saveExams,
} from "./lib/bankRepository.js";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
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
        const path = url.searchParams.get("path");
        if (typeof path !== "string" || path.length > 512)
          return json({ error: "Choose a topic question bank from the list." }, 400);
        return json({ bank: await loadBank(owner, repo, branch, token, path) });
      }
      return json({ error: "We couldn't complete that request. Please try again." }, 400);
    }

    if (request.method === "DELETE") {
      const url = new URL(request.url);
      if (url.searchParams.get("action") !== "exam")
        return json({ error: "We couldn't complete that request. Please try again." }, 400);
      const name = url.searchParams.get("name");
      if (typeof name !== "string" || !EXAM_PRESETS.includes(name))
        return json({ error: "Choose one of the available exams." }, 400);
      const exams = await getExams(owner, repo, branch, token);
      if (!exams.includes(name))
        return json({ error: "That exam has already been removed from the list." }, 404);
      const remaining = exams.filter((exam) => exam !== name);
      await removeExam(owner, repo, branch, token, name);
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
      if (!body.bank || typeof body.bank !== "object")
        return json({ error: "That file doesn't contain a topic question bank. Please choose a JSON bank and try again." }, 400);
      if (body.action === "append-topic") {
        const result = await appendQuestionTopic(owner, repo, branch, token, body.bank);
        return json({ saved: true, ...result }, 201);
      }
      if (body.action === "preview" && !body.bank.exam && !body.bank.stage)
        return json({ path: await previewBank(owner, repo, branch, token, body.bank) });
      const exam = body.bank.exam;
      const exams = await getExams(owner, repo, branch, token);
      const examName = EXAM_PRESETS.find((value) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-") === exam);
      if (!examName || !exams.includes(examName))
        return json({ error: "That exam is no longer available. Choose another exam and try again." }, 409);
      if (body.action === "preview")
        return json({ path: await previewBank(owner, repo, branch, token, body.bank) });
      const path = await createBank(owner, repo, branch, token, body.bank);
      return json({ saved: true, path }, 201);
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
