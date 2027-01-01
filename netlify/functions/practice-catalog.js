import { SUBJECT_PRESETS } from "../../shared/questionBankConstants.js";
import { listBankSummaries } from "./lib/bankRepository.js";
import {
  apiUrl,
  decodeContent,
  encodeContent,
  githubError,
  githubRequest,
} from "./lib/githubClient.js";

const CATALOG_PATH = "data/practice-topics.json";
const MAX_SUBJECTS = 300;
const MAX_TOPICS_PER_SUBJECT = 1000;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function failure(message, status = 502) {
  return Object.assign(new Error(message), { status });
}

function validateSubjects(subjects) {
  if (!Array.isArray(subjects) || subjects.length > MAX_SUBJECTS)
    throw failure("Provide a valid subject list.", 400);
  const subjectNames = new Set();
  return subjects.map((subject) => {
    const name = typeof subject?.name === "string" ? subject.name.trim() : "";
    if (!name || name.length > 80 || !Array.isArray(subject.topics) ||
      subject.topics.length > MAX_TOPICS_PER_SUBJECT)
      throw failure("Every subject needs a name and a valid topic list.", 400);
    const subjectKey = name.toLocaleLowerCase();
    if (subjectNames.has(subjectKey))
      throw failure("Subject names can't be duplicated.", 400);
    subjectNames.add(subjectKey);
    const topicNames = new Set();
    const topics = subject.topics.map((topic) => {
      if (typeof topic !== "string" || !topic.trim() || topic.trim().length > 100)
        throw failure(`Every topic in ${name} needs a valid name.`, 400);
      const topicName = topic.trim();
      const key = topicName.toLocaleLowerCase();
      if (topicNames.has(key))
        throw failure(`Topics can't be duplicated inside ${name}.`, 400);
      topicNames.add(key);
      return topicName;
    });
    return { name, topics };
  });
}

async function readCatalog(owner, repo, branch, token) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, CATALOG_PATH),
    token,
  );
  if (response.status === 404) return { subjects: [], sha: null, exists: false };
  if (!response.ok) throw githubError(payload, 502);
  if (typeof payload?.sha !== "string" || typeof payload.content !== "string")
    throw failure("We couldn't read the Practice catalog.");
  try {
    const catalog = JSON.parse(decodeContent(payload.content));
    try {
      return { subjects: validateSubjects(catalog.subjects), sha: payload.sha, exists: true };
    } catch {
      throw failure("The Practice catalog data is invalid. Please contact the site administrator.");
    }
  } catch (error) {
    if (error.status) throw error;
    throw failure("The Practice catalog can't be opened. Please contact the site administrator.");
  }
}

async function writeCatalog(owner, repo, branch, token, subjects, sha) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, CATALOG_PATH),
    token,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        message: "Update Practice subject topics",
        content: encodeContent(JSON.stringify({ subjects }, null, 2)),
        branch,
        ...(sha ? { sha } : {}),
      }),
    },
  );
  if (!response.ok) {
    const error = githubError(payload, response.status);
    throw error;
  }
}

function bankSubjects(banks) {
  const subjects = new Map();
  for (const bank of banks) {
    for (const subject of bank.subjects || []) {
      const name = subject.name?.en?.trim();
      if (!name) continue;
      const key = name.toLocaleLowerCase();
      const current = subjects.get(key) || { name, topics: [] };
      for (const entry of subject.topics || []) {
        const topic = entry.name?.en?.trim();
        if (topic && !current.topics.some((item) =>
          item.toLocaleLowerCase() === topic.toLocaleLowerCase()))
          current.topics.push(topic);
      }
      subjects.set(key, current);
    }
  }
  return [...subjects.values()];
}

function validateBankSubjectDeletions(subjects, savedBankSubjects) {
  const submittedByName = new Map(subjects.map((subject) => [
    subject.name.toLocaleLowerCase(),
    subject,
  ]));
  for (const bankSubject of savedBankSubjects) {
    const submitted = submittedByName.get(bankSubject.name.toLocaleLowerCase());
    if (!submitted)
      throw failure(`Can't delete ${bankSubject.name} because it has saved questions.`, 409);
    for (const topic of bankSubject.topics) {
      if (!submitted.topics.some((name) =>
        name.toLocaleLowerCase() === topic.toLocaleLowerCase()))
        throw failure(`Can't delete ${topic} from ${bankSubject.name} because it has saved questions.`, 409);
    }
  }
}

export default async function handler(request) {
  const { GITHUB_TOKEN: token, GITHUB_OWNER: owner, GITHUB_REPO: repo, GITHUB_BRANCH: branch } = process.env;
  if (!token || !owner || !repo || !branch)
    return json({ error: "Practice catalog storage isn't ready yet. Please contact the site administrator." }, 503);

  try {
    if (request.method === "GET") {
      const [catalog, banks] = await Promise.all([
        readCatalog(owner, repo, branch, token),
        listBankSummaries(owner, repo, branch, token),
      ]);
      return json({
        subjects: catalog.subjects,
        presets: catalog.exists ? [] : SUBJECT_PRESETS,
        bankSubjects: bankSubjects(banks),
      });
    }
    if (request.method === "PUT") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "We couldn't read the Practice catalog update." }, 400);
      }
      const subjects = validateSubjects(body?.subjects);
      const catalog = await readCatalog(owner, repo, branch, token);
      const savedBankSubjects = bankSubjects(
        await listBankSummaries(owner, repo, branch, token),
      );
      validateBankSubjectDeletions(subjects, savedBankSubjects);
      await writeCatalog(owner, repo, branch, token, subjects, catalog.sha);
      return json({ saved: true, subjects });
    }
    return json({ error: "We couldn't complete that request. Please try again." }, 405);
  } catch (error) {
    console.error("Practice catalog storage request failed:", error);
    return json({
      error: error.status ? error.message : "We couldn't reach Practice catalog storage. Please try again later.",
    }, error.status || 502);
  }
}
