import {
  apiUrl,
  decodeContent,
  encodeContent,
  githubError,
  githubRequest,
} from "./githubClient.js";

const INDEX_PATH = "data/practice-index.json";
const CATALOG_PATH = "data/practice-topics.json";
const MAX_SUBJECTS = 300;
const MAX_TOPICS_PER_SUBJECT = 1000;

function failure(message, status = 502) {
  return Object.assign(new Error(message), { status });
}

export function validateCatalogSubjects(subjects) {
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

export async function readPracticeCatalog(owner, repo, branch, token) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, CATALOG_PATH),
    token,
  );
  if (response.status === 404)
    return { subjects: [], sha: null, exists: false };
  if (!response.ok) throw githubError(payload, 502);
  if (typeof payload?.sha !== "string" || typeof payload.content !== "string")
    throw failure("We couldn't read the Practice catalog.");
  try {
    const catalog = JSON.parse(decodeContent(payload.content));
    try {
      return {
        subjects: validateCatalogSubjects(catalog.subjects),
        sha: payload.sha,
        exists: true,
      };
    } catch {
      throw failure("The Practice catalog data is invalid. Please contact the site administrator.");
    }
  } catch (error) {
    if (error.status) throw error;
    throw failure("The Practice catalog can't be opened. Please contact the site administrator.");
  }
}

function validatePracticeIndex(index) {
  if (
    !index || typeof index !== "object" || Array.isArray(index) ||
    index.version !== 1 ||
    typeof index.initialized !== "boolean" ||
    typeof index.catalogExists !== "boolean" ||
    !(typeof index.catalogSha === "string" || index.catalogSha === null)
  ) throw failure("The subject and topic index is damaged. Please contact the site administrator.");
  try {
    index.subjects = validateCatalogSubjects(index.subjects);
  } catch {
    throw failure("The subject and topic index is damaged. Please contact the site administrator.");
  }
  if (!Array.isArray(index.bankSubjects))
    throw failure("The subject and topic index is damaged. Please contact the site administrator.");
  const subjectNames = new Set();
  for (const subject of index.bankSubjects) {
    const subjectKey = typeof subject?.name === "string"
      ? subject.name.trim().toLocaleLowerCase()
      : "";
    if (
      typeof subject?.name !== "string" || !subject.name.trim() ||
      !Array.isArray(subject.topics) || subjectNames.has(subjectKey)
    ) throw failure("The subject and topic index is damaged. Please contact the site administrator.");
    subjectNames.add(subjectKey);
    const topicNames = new Set();
    for (const topic of subject.topics) {
      const key = typeof topic?.name === "string"
        ? topic.name.trim().toLocaleLowerCase()
        : "";
      if (
        !key || key.length > 100 || topicNames.has(key) ||
        typeof topic.path !== "string" ||
        (topic.updatedAt !== undefined && typeof topic.updatedAt !== "string")
      ) throw failure("The subject and topic index is damaged. Please contact the site administrator.");
      topicNames.add(key);
    }
  }
  return index;
}

export async function readPracticeIndex(owner, repo, branch, token) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, INDEX_PATH),
    token,
  );
  if (response.status === 404) return null;
  if (!response.ok) throw githubError(payload, 502);
  if (typeof payload?.sha !== "string" || typeof payload.content !== "string")
    throw failure("We couldn't read the subject and topic index.");
  try {
    const content = decodeContent(payload.content);
    if (!content.trim()) {
      console.warn(
        "The subject and topic index is empty; rebuilding it from saved catalog and bank data.",
      );
      return { index: null, sha: payload.sha };
    }
    return {
      index: validatePracticeIndex(JSON.parse(content)),
      sha: payload.sha,
    };
  } catch (error) {
    if (error.status) throw error;
    throw failure("The subject and topic index can't be opened. Please contact the site administrator.");
  }
}

async function writePracticeIndex(owner, repo, branch, token, index, sha) {
  validatePracticeIndex(index);
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, INDEX_PATH),
    token,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        message: "Update subject and topic index",
        content: encodeContent(JSON.stringify(index, null, 2)),
        branch,
        ...(sha ? { sha } : {}),
      }),
    },
  );
  if (!response.ok) {
    const error = githubError(payload, 502);
    error.status = response.status;
    throw error;
  }
}

export async function updatePracticeIndex(
  owner,
  repo,
  branch,
  token,
  initialize,
  update,
) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const stored = await readPracticeIndex(owner, repo, branch, token);
    const index = stored?.index || await initialize();
    update(index);
    try {
      await writePracticeIndex(owner, repo, branch, token, index, stored?.sha);
      return index;
    } catch (error) {
      if ((error.status === 409 || error.status === 422) && attempt < 2)
        continue;
      throw error;
    }
  }
  throw failure("The subject and topic index couldn't be updated after concurrent changes.");
}

export function bankSubjectsFromSummaries(banks) {
  const subjects = new Map();
  for (const bank of banks) {
    for (const bankSubject of bank.subjects || []) {
      const name = bankSubject.name?.en?.trim();
      if (!name) continue;
      const key = name.toLocaleLowerCase();
      const current = subjects.get(key) || { name, topics: [] };
      for (const bankTopic of bankSubject.topics || []) {
        const topicName = bankTopic.name?.en?.trim();
        if (!topicName) continue;
        const topicKey = topicName.toLocaleLowerCase();
        if (!current.topics.some((topic) =>
          topic.name.toLocaleLowerCase() === topicKey))
          current.topics.push({ name: topicName, path: bank.path });
      }
      subjects.set(key, current);
    }
  }
  return [...subjects.values()];
}

export function mergeBankTopics(index, subject, topics, path) {
  const name = subject?.en?.trim();
  if (!name) throw failure("The uploaded bank has invalid subject details.", 400);
  const key = name.toLocaleLowerCase();
  const savedSubject = index.bankSubjects.find((item) =>
    item.name.toLocaleLowerCase() === key);
  const target = savedSubject || { name, topics: [] };
  for (const topic of topics) {
    const topicName = (topic?.name?.en || topic?.en || "").trim();
    if (!topicName) throw failure("The uploaded bank has invalid topic details.", 400);
    const topicKey = topicName.toLocaleLowerCase();
    const existing = target.topics.find((item) =>
      item.name.toLocaleLowerCase() === topicKey);
    if (existing) {
      existing.path = path;
      existing.updatedAt = new Date().toISOString();
    } else {
      target.topics.push({
        name: topicName,
        path,
        updatedAt: new Date().toISOString(),
      });
    }
  }
  if (!savedSubject) index.bankSubjects.push(target);
}

export function mergeBankSubjects(index, additions) {
  for (const addition of additions) {
    const key = addition.name.toLocaleLowerCase();
    let subject = index.bankSubjects.find((item) =>
      item.name.toLocaleLowerCase() === key);
    if (!subject) {
      subject = { name: addition.name, topics: [] };
      index.bankSubjects.push(subject);
    }
    for (const topic of addition.topics) {
      const topicKey = topic.name.toLocaleLowerCase();
      const existing = subject.topics.find((item) =>
        item.name.toLocaleLowerCase() === topicKey);
      if (!existing) {
        subject.topics.push(topic);
      } else if (topic.updatedAt) {
        Object.assign(existing, topic);
      }
    }
  }
}

export function bankSubjectsForResponse(bankSubjects) {
  return bankSubjects.map(({ name, topics }) => ({
    name,
    topics: topics.map(({ name: topicName }) => topicName),
  }));
}
