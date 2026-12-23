import { EXAM_PRESETS, STAGE_PRESETS } from "../../../shared/questionBankConstants.js";
import {
  apiUrl,
  decodeContent,
  encodeContent,
  githubError,
  githubRequest,
} from "./githubClient.js";

const INDEX_PATH = "data/index.json";
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function failure(message, status = 502) {
  return Object.assign(new Error(message), { status });
}

function slug(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function topicPath(bank) {
  const ids = [bank?.exam, bank?.stage, bank?.subject?.id, bank?.topic?.id];
  if (ids.some((id) => typeof id !== "string" || !ID.test(id)))
    throw failure("Use valid exam, stage, subject, and topic IDs.", 400);
  return `${ids.join("/")}.json`;
}

function displayId(id) {
  return id.split("-").map((part) =>
    part ? `${part[0].toUpperCase()}${part.slice(1)}` : "",
  ).join(" ");
}

function displayExam(id) {
  const exact = EXAM_PRESETS.find((name) => slug(name) === id);
  if (exact) return exact;
  const legacy = {
    "rrb-je": "RRB JE",
    "rrb-ntpc": "RRB NTPC (Graduate)",
    "rrb-ntpc-graduate": "RRB NTPC (Graduate)",
    "rrb-ntpc-undergraduate": "RRB NTPC (Undergraduate)",
    "rrb-alp": "RRB ALP",
    "rrb-technician": "RRB Technician (Grade I Signal)",
    "rrb-section-controller": "RRB Section Controller",
    "rrb-group-d": "RRB Group D",
  };
  return legacy[id] || id;
}

function displayStage(id) {
  const legacy = {
    "cbt-1": "CBT 1",
    "cbt-2": "CBT 2",
  };
  return legacy[id] ||
    STAGE_PRESETS.find((name) => slug(name) === id) ||
    id;
}

function validateManifest(manifest) {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest))
    throw failure("The question bank index is damaged. Please contact the site administrator.");
  for (const [exam, stages] of Object.entries(manifest)) {
    if (!ID.test(exam) || !stages || typeof stages !== "object" || Array.isArray(stages))
      throw failure("The question bank index is damaged. Please contact the site administrator.");
    for (const [stage, subjects] of Object.entries(stages)) {
      if (!ID.test(stage) || !subjects || typeof subjects !== "object" || Array.isArray(subjects))
        throw failure("The question bank index is damaged. Please contact the site administrator.");
      for (const [subject, topics] of Object.entries(subjects)) {
        if (!ID.test(subject) || !topics || typeof topics !== "object" || Array.isArray(topics))
          throw failure("The question bank index is damaged. Please contact the site administrator.");
        for (const [topic, path] of Object.entries(topics)) {
          if (!ID.test(topic) || typeof path !== "string" ||
            path !== `${exam}/${stage}/${subject}/${topic}.json`)
            throw failure("The question bank index contains an invalid topic path.");
        }
      }
    }
  }
  return manifest;
}

async function readIndex(owner, repo, branch, token) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, INDEX_PATH),
    token,
  );
  if (response.status === 404) return { manifest: {}, sha: null };
  if (!response.ok) throw githubError(payload, 502);
  if (typeof payload?.content !== "string" || typeof payload?.sha !== "string")
    throw failure("We couldn't read the question bank index.");
  let manifest;
  try {
    manifest = JSON.parse(decodeContent(payload.content));
  } catch {
    throw failure("The question bank index can't be opened. Please contact the site administrator.");
  }
  return { manifest: validateManifest(manifest), sha: payload.sha };
}

async function writeIndex(owner, repo, branch, token, manifest, sha) {
  const body = {
    message: "Update topic question bank index",
    content: encodeContent(JSON.stringify(manifest, null, 2)),
    branch,
    ...(sha ? { sha } : {}),
  };
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, INDEX_PATH),
    token,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) throw githubError(payload, 502);
}

async function readTopic(owner, repo, branch, token, path) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, `data/${path}`),
    token,
  );
  if (!response.ok) throw response.status === 404
    ? failure("We couldn't find that topic question bank. Refresh the list and try again.", 404)
    : githubError(payload, 502);
  if (typeof payload?.content !== "string") throw failure("We couldn't open that topic question bank.");
  try {
    const bank = JSON.parse(decodeContent(payload.content));
    const parts = [bank?.exam, bank?.stage, bank?.subject?.id, bank?.topic?.id];
    if (
      parts.some((id) => typeof id !== "string" || !ID.test(id)) ||
      `${parts.join("/")}.json` !== path
    ) throw failure("That topic file does not match its manifest path.");
    return bank;
  } catch {
    throw failure("That topic question bank can't be opened because its file is damaged.");
  }
}

function pathsInManifest(manifest) {
  return Object.values(manifest).flatMap((stages) =>
    Object.values(stages).flatMap((subjects) =>
      Object.values(subjects).flatMap((topics) => Object.values(topics)),
    ),
  );
}

function hasTopics(stages) {
  return Object.values(stages).some((subjects) =>
    Object.values(subjects).some((topics) => Object.keys(topics).length > 0),
  );
}

export async function listBankSummaries(owner, repo, branch, token) {
  const { manifest } = await readIndex(owner, repo, branch, token);
  const banks = pathsInManifest(manifest).map((path) => {
    const [exam, stage, subjectId, topicFile] = path.split("/");
    const topicId = topicFile.slice(0, -5);
    const subjectName = displayId(subjectId);
    const topicName = displayId(topicId);
    const subject = {
      id: subjectId,
      name: { en: subjectName, hi: "" },
      topics: [{ id: topicId, name: { en: topicName, hi: "" } }],
    };
    return {
      name: topicName,
      path,
      category: {
        exam: displayExam(exam),
        stage: displayStage(stage),
        subject: subjectName,
        topic: topicName,
      },
      subjects: [subject],
    };
  });
  return banks.sort((a, b) => a.path.localeCompare(b.path));
}

export async function getExams(owner, repo, branch, token) {
  const { manifest } = await readIndex(owner, repo, branch, token);
  const available = new Set(Object.keys(manifest));
  const legacyIds = {
    "RRB JE": "rrb-je",
    "RRB NTPC (Graduate)": "rrb-ntpc-graduate",
    "RRB NTPC (Undergraduate)": "rrb-ntpc-undergraduate",
    "RRB ALP": "rrb-alp",
    "RRB Technician (Grade I Signal)": "rrb-technician",
    "RRB Technician (Grade III)": "rrb-technician",
    "RRB Group D": "rrb-group-d",
    "RRB Section Controller": "rrb-section-controller",
  };
  return EXAM_PRESETS.filter((exam) => {
    const id = legacyIds[exam] || slug(exam);
    return available.has(id) || available.has(slug(exam));
  });
}

export async function saveExams(owner, repo, branch, token, exams) {
  const { manifest, sha } = await readIndex(owner, repo, branch, token);
  for (const exam of exams) {
    const id = slug(exam);
    if (!ID.test(id)) throw failure("Choose a valid exam.", 400);
    manifest[id] ||= {};
  }
  await writeIndex(owner, repo, branch, token, manifest, sha);
}

export async function removeExam(owner, repo, branch, token, name) {
  const { manifest, sha } = await readIndex(owner, repo, branch, token);
  const id = slug(name);
  if (!Object.hasOwn(manifest, id))
    throw failure("That exam has already been removed from the list.", 404);
  if (hasTopics(manifest[id]))
    throw failure("This exam still has saved topic question banks, so it can't be removed yet.", 409);
  delete manifest[id];
  await writeIndex(owner, repo, branch, token, manifest, sha);
}

export async function loadBank(owner, repo, branch, token, path) {
  const { manifest } = await readIndex(owner, repo, branch, token);
  if (!pathsInManifest(manifest).includes(path))
    throw failure("We couldn't find that topic question bank. Refresh the list and try again.", 404);
  return readTopic(owner, repo, branch, token, path);
}

export async function createBank(owner, repo, branch, token, bank) {
  const path = topicPath(bank);
  if (
    typeof bank.subject?.en !== "string" || typeof bank.subject?.hi !== "string" ||
    typeof bank.topic?.en !== "string" || typeof bank.topic?.hi !== "string" ||
    !bank.subject.en.trim() || !bank.topic.en.trim() ||
    !Array.isArray(bank.questions) || !bank.questions.length
  ) throw failure("Add bilingual subject and topic names and at least one question.", 400);
  const questionIds = new Set();
  for (const question of bank.questions) {
    const optionKeys = Array.isArray(question?.options)
      ? question.options.map((option) => option?.key)
      : [];
    if (
      typeof question?.id !== "string" || !question.id.trim() ||
      questionIds.has(question.id) ||
      typeof question?.label !== "string" || !question.label.trim() ||
      typeof question?.title?.en !== "string" || typeof question?.title?.hi !== "string" ||
      (!question.title.en.trim() && !question.title.hi.trim()) ||
      optionKeys.length < 2 || optionKeys.length > 4 ||
      optionKeys.some((key) => !["A", "B", "C", "D"].includes(key)) ||
      new Set(optionKeys).size !== optionKeys.length ||
      !Array.isArray(question.answers) || question.answers.length !== 1 ||
      !optionKeys.includes(question.answers[0]) ||
      question.options.some((option) =>
        typeof option.en !== "string" || typeof option.hi !== "string" ||
        (!option.en.trim() && !option.hi.trim()),
      ) ||
      typeof question.explanation?.en !== "string" ||
      typeof question.explanation?.hi !== "string"
    ) throw failure("A topic bank question has an invalid title, option, answer, or explanation.", 400);
    questionIds.add(question.id);
  }
  const index = await readIndex(owner, repo, branch, token);
  const [exam, stage, subject, topicFile] = path.split("/");
  const topic = topicFile.slice(0, -5);
  const topics = index.manifest[exam]?.[stage]?.[subject];
  if (topics?.[topic])
    throw failure("That topic already has a question bank. Choose a different topic ID.", 409);

  const fileUrl = apiUrl(owner, repo, branch, `data/${path}`);
  const existing = await githubRequest(fileUrl, token);
  if (existing.response.ok)
    throw failure("That topic file already exists but isn't listed in the question bank index.", 409);
  if (existing.response.status !== 404) throw githubError(existing.payload, 502);

  const { response, payload } = await githubRequest(fileUrl, token, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      message: `Add topic question bank: ${topic}`,
      content: encodeContent(JSON.stringify(bank, null, 2)),
      branch,
    }),
  });
  if (!response.ok) throw githubError(payload, 502);

  index.manifest[exam] ||= {};
  index.manifest[exam][stage] ||= {};
  index.manifest[exam][stage][subject] ||= {};
  index.manifest[exam][stage][subject][topic] = path;
  await writeIndex(owner, repo, branch, token, index.manifest, index.sha);
  return path;
}
