import { EXAM_PRESETS } from "../../../shared/questionBankConstants.js";
import {
  apiUrl,
  decodeContent,
  encodeContent,
  githubError,
  githubRequest,
} from "./githubClient.js";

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
    bank = JSON.parse(decodeContent(payload.content));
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

export async function listBankSummaries(owner, repo, branch, token) {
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

export async function getExams(owner, repo, branch, token) {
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
    stored = JSON.parse(decodeContent(payload.content));
  } catch {
    throw Object.assign(new Error("The shared exam list can't be opened. Please contact the site administrator."), { status: 502 });
  }
  if (!Array.isArray(stored) || !stored.every((exam) => EXAM_PRESETS.includes(exam)))
    throw Object.assign(new Error("The shared exam list can't be opened. Please contact the site administrator."), { status: 502 });
  return EXAM_PRESETS.filter((exam) => stored.includes(exam));
}

export async function saveExams(owner, repo, branch, token, exams) {
  const url = apiUrl(owner, repo, branch, "data/exams.json");
  const current = await githubRequest(url, token);
  if (!current.response.ok && current.response.status !== 404)
    throw githubError(current.payload, 502);
  const body = {
    message: "Update available question bank exams",
    content: encodeContent(JSON.stringify(exams, null, 2)),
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

export async function loadBank(owner, repo, branch, token, name) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, `data/${name}.json`),
    token,
  );
  if (response.status === 404)
    throw Object.assign(new Error("We couldn't find that saved question bank. Refresh the list and try again."), { status: 404 });
  if (!response.ok) throw githubError(payload, 502);
  if (typeof payload?.content !== "string")
    throw Object.assign(new Error("We couldn't open that saved question bank. Please try again."), { status: 502 });
  try {
    return JSON.parse(decodeContent(payload.content));
  } catch {
    throw Object.assign(
      new Error("That saved question bank can't be opened because its file is damaged. Please upload it again."),
      { status: 502 },
    );
  }
}

export async function createBank(owner, repo, branch, token, name, content) {
  const url = apiUrl(owner, repo, branch, `data/${name}.json`);
  const existing = await githubRequest(url, token);
  if (existing.response.ok)
    throw Object.assign(new Error("That name is already in use. Please choose a different bank name."), { status: 409 });
  if (existing.response.status !== 404) throw githubError(existing.payload, 502);

  const { response, payload } = await githubRequest(url, token, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      message: `Add question bank: ${name}`,
      content: encodeContent(JSON.stringify(content, null, 2)),
      branch,
    }),
  });
  if (response.ok) return;
  if (response.status === 409)
    throw Object.assign(new Error("That name is already in use. Please choose a different bank name."), { status: 409 });
  if (response.status === 422) {
    const current = await githubRequest(url, token);
    if (current.response.ok)
      throw Object.assign(new Error("That name is already in use. Please choose a different bank name."), { status: 409 });
  }
  throw githubError(payload, 502);
}
