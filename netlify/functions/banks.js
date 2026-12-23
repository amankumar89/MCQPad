import { Buffer } from "node:buffer";
import { EXAM_PRESETS } from "../../src/bankModel.js";

const API = "https://api.github.com";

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

function apiUrl(owner, repo, branch, path) {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const url = new URL(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`, API);
  url.searchParams.set("ref", branch);
  return url;
}

async function githubRequest(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
      ...options.headers,
    },
  });
  const raw = await response.text();
  let payload;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }
  return { response, payload };
}

function githubError(payload, status) {
  const error = new Error("Question bank storage is having trouble right now. Please try again shortly.");
  error.status = status;
  error.cause = payload?.message;
  return error;
}

function displayName(value) {
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object")
    return String(value.en || value.hi || "").trim();
  return "";
}

async function bankSummary(owner, repo, branch, token, file) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, `data/${file.name}`),
    token,
  );
  if (response.status === 404) return { name: file.name.slice(0, -5), category: null, subjects: [] };
  if (!response.ok) throw githubError(payload, 502);
  if (typeof payload?.content !== "string")
    return { name: file.name.slice(0, -5), category: null, subjects: [] };
  let bank;
  try {
    bank = JSON.parse(Buffer.from(payload.content.replace(/\s/g, ""), "base64").toString("utf8"));
  } catch {
    return { name: file.name.slice(0, -5), category: null, subjects: [] };
  }
  const category = bank?.category && typeof bank.category === "object"
    ? Object.fromEntries(
      ["exam", "stage", "subject", "topic"]
        .filter((key) => typeof bank.category[key] === "string" && bank.category[key].trim())
        .map((key) => [key, bank.category[key].trim()]),
    )
    : null;
  const subjects = Array.isArray(bank?.subjects)
    ? bank.subjects.map((subject) => ({
      name: displayName(subject?.name ?? subject?.subject),
      topics: Array.isArray(subject?.topics)
        ? subject.topics.map((topic) => displayName(topic?.name ?? topic?.topic)).filter(Boolean)
        : [],
    })).filter((subject) => subject.name)
    : [];
  return { name: file.name.slice(0, -5), category, subjects };
}

async function listBankSummaries(owner, repo, branch, token) {
  const { response, payload } = await githubRequest(apiUrl(owner, repo, branch, "data"), token);
  if (response.status === 404) return [];
  if (!response.ok) throw githubError(payload, 502);
  if (!Array.isArray(payload))
    throw Object.assign(new Error("We couldn't read the saved question banks. Please refresh and try again."), { status: 502 });
  const files = payload.filter(
    (file) => file.type === "file" && file.name.endsWith(".json") && file.name.toLowerCase() !== "exams.json",
  );
  const banks = new Array(files.length);
  let nextFile = 0;
  await Promise.all(Array.from({ length: Math.min(5, files.length) }, async () => {
    while (nextFile < files.length) {
      const index = nextFile++;
      banks[index] = await bankSummary(owner, repo, branch, token, files[index]);
    }
  }));
  return banks.sort((a, b) => a.name.localeCompare(b.name));
}

async function getExams(owner, repo, branch, token) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, "data/exams.json"),
    token,
  );
  if (response.status === 404) return [...EXAM_PRESETS];
  if (!response.ok) throw githubError(payload, 502);
  if (typeof payload?.content !== "string")
    throw Object.assign(new Error("We couldn't read the shared exam list. Please try again."), { status: 502 });
  let stored;
  try {
    stored = JSON.parse(Buffer.from(payload.content.replace(/\s/g, ""), "base64").toString("utf8"));
  } catch {
    throw Object.assign(new Error("The shared exam list can't be opened. Please contact the site administrator."), { status: 502 });
  }
  if (!Array.isArray(stored) || !stored.every((exam) => EXAM_PRESETS.includes(exam)))
    throw Object.assign(new Error("The shared exam list can't be opened. Please contact the site administrator."), { status: 502 });
  return EXAM_PRESETS.filter((exam) => stored.includes(exam));
}

async function saveExams(owner, repo, branch, token, exams) {
  const path = "data/exams.json";
  const url = apiUrl(owner, repo, branch, path);
  const current = await githubRequest(url, token);
  if (!current.response.ok && current.response.status !== 404)
    throw githubError(current.payload, 502);
  const contents = JSON.stringify(exams, null, 2);
  const body = {
    message: "Update available question bank exams",
    content: Buffer.from(new TextEncoder().encode(contents)).toString("base64"),
    branch,
  };
  if (current.response.ok) {
    if (typeof current.payload?.sha !== "string")
      throw Object.assign(new Error("We couldn't update the shared exam list. Please try again."), { status: 502 });
    body.sha = current.payload.sha;
  }
  const { response, payload } = await githubRequest(url, token, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw githubError(payload, 502);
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
        const { response, payload } = await githubRequest(
          apiUrl(owner, repo, branch, `data/${name}.json`),
          token,
        );
        if (response.status === 404)
          return json({ error: "We couldn't find that saved question bank. Refresh the list and try again." }, 404);
        if (!response.ok) throw githubError(payload, 502);
        if (typeof payload?.content !== "string")
          throw Object.assign(new Error("We couldn't open that saved question bank. Please try again."), { status: 502 });
        const content = Buffer.from(payload.content.replace(/\s/g, ""), "base64").toString("utf8");
        try {
          return json({ bank: JSON.parse(content) });
        } catch {
          throw Object.assign(
            new Error("That saved question bank can't be opened because its file is damaged. Please upload it again."),
            { status: 502 },
          );
        }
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

      const path = `data/${name}.json`;
      const fileUrl = apiUrl(owner, repo, branch, path);
      const existing = await githubRequest(fileUrl, token);
      if (existing.response.ok)
        return json({ error: "That name is already in use. Please choose a different bank name." }, 409);
      if (existing.response.status !== 404)
        throw githubError(existing.payload, 502);

      const contents = JSON.stringify(body.content, null, 2);
      const encoded = Buffer.from(new TextEncoder().encode(contents)).toString("base64");
      const { response, payload } = await githubRequest(fileUrl, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          message: `Add question bank: ${name}`,
          content: encoded,
          branch,
        }),
      });
      if (!response.ok) {
        if (response.status === 409)
          return json({ error: "That name is already in use. Please choose a different bank name." }, 409);
        if (response.status === 422) {
          const current = await githubRequest(fileUrl, token);
          if (current.response.ok)
            return json({ error: "That name is already in use. Please choose a different bank name." }, 409);
        }
        throw githubError(payload, 502);
      }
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
