import { restoreSession } from "../../src/features/practice/model.js";
import {
  createAttempt,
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
