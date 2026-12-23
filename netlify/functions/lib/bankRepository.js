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
  return id.replace(/-upload-\d+$/, "").split("-").map((part) =>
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
          const legacyPath = `${exam}/${stage}/${subject}/${topic}.json`;
          const subjectFilePath = typeof path === "string" &&
            path.startsWith(`${exam}/${stage}/${subject}/`) &&
            new RegExp(`^(?:\\d{3,}-)?${subject}\\.json$`).test(
              path.slice(`${exam}/${stage}/${subject}/`.length),
            );
          if (!ID.test(topic) || typeof path !== "string" ||
            (path !== legacyPath && !subjectFilePath))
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

function isSubjectFilePath(path, exam, stage, subject) {
  const prefix = `${exam}/${stage}/${subject}/`;
  return path.startsWith(prefix) &&
    new RegExp(`^(?:\\d{3,}-)?${subject}\\.json$`).test(path.slice(prefix.length));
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
    const subjectPath = isSubjectFilePath(
      path,
      bank?.exam,
      bank?.stage,
      bank?.subject?.id,
    );
    if (subjectPath && Array.isArray(bank?.topics)) {
      if (
        typeof bank.subject.en !== "string" ||
        typeof bank.subject.hi !== "string" ||
        !bank.subject.en.trim() ||
        !Array.isArray(bank.topics) ||
        !bank.topics.length ||
        bank.topics.some((topic) =>
          !ID.test(topic?.id || "") ||
          typeof topic?.name?.en !== "string" ||
          !topic.name.en.trim() ||
          !Array.isArray(topic.questions) ||
          !topic.questions.length,
        )
      ) throw failure("That subject file does not contain valid topics.");
    } else {
      const parts = [bank?.exam, bank?.stage, bank?.subject?.id, bank?.topic?.id];
      if (
        parts.some((id) => typeof id !== "string" || !ID.test(id)) ||
        `${parts.join("/")}.json` !== path
      ) throw failure("That topic file does not match its manifest path.");
    }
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
  const entriesByPath = new Map();
  for (const [exam, stages] of Object.entries(manifest)) {
    for (const [stage, subjects] of Object.entries(stages)) {
      for (const [subject, topics] of Object.entries(subjects)) {
        for (const [topic, path] of Object.entries(topics)) {
          const entries = entriesByPath.get(path) || [];
          entries.push({ exam, stage, subject, topic });
          entriesByPath.set(path, entries);
        }
      }
    }
  }

  const banks = [];
  for (const [path, entries] of entriesByPath) {
    const { exam, stage, subject: subjectId } = entries[0];
    if (!isSubjectFilePath(path, exam, stage, subjectId)) {
      for (const entry of entries) {
        const subjectName = displayId(entry.subject);
        const topicName = displayId(entry.topic);
        const subject = {
          id: entry.subject,
          name: { en: subjectName, hi: "" },
          topics: [{ id: entry.topic, name: { en: topicName, hi: "" } }],
        };
        banks.push({
          name: topicName,
          path,
          topicId: entry.topic,
          category: {
            exam: displayExam(entry.exam),
            stage: displayStage(entry.stage),
            subject: subjectName,
            topic: topicName,
          },
          subjects: [subject],
        });
      }
      continue;
    }

    const bank = await readTopic(owner, repo, branch, token, path);
    if (Array.isArray(bank.topics)) {
      const topicIds = new Set(bank.topics.map((topic) => topic.id));
      for (const entry of entries) {
        if (!topicIds.has(entry.topic))
          throw failure("The subject file does not contain a topic listed in the index.");
        const topic = bank.topics.find((item) => item.id === entry.topic);
        const topicName = topic.name.en;
        const subjectName = bank.subject.en;
        const subject = {
          id: entry.subject,
          name: bank.subject,
          topics: [{ id: topic.id, name: topic.name }],
        };
        banks.push({
          name: topicName,
          path,
          topicId: topic.id,
          category: {
            exam: displayExam(entry.exam),
            stage: displayStage(entry.stage),
            subject: subjectName,
            topic: topicName,
          },
          subjects: [subject],
        });
      }
    } else {
      const entry = entries[0];
      const topicName = bank.topic.en;
      const subjectName = bank.subject.en;
      const subject = {
        id: entry.subject,
        name: bank.subject,
        topics: [{ id: bank.topic.id, name: bank.topic }],
      };
      banks.push({
        name: topicName,
        path,
        topicId: bank.topic.id,
        category: {
          exam: displayExam(entry.exam),
          stage: displayStage(entry.stage),
          subject: subjectName,
          topic: topicName,
        },
        subjects: [subject],
      });
    }
  }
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

function validateBankQuestions(questions) {
  if (!Array.isArray(questions) || !questions.length)
    throw failure("Add at least one question to every topic.", 400);
  const questionIds = new Set();
  for (const question of questions) {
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
}

async function findSubjectPath(
  owner,
  repo,
  branch,
  token,
  manifest,
  exam,
  stage,
  subjectId,
) {
  let version = 0;
  while (version < 1000000) {
    const fileName = version === 0
      ? `${subjectId}.json`
      : `${String(version).padStart(3, "0")}-${subjectId}.json`;
    const path = `${exam}/${stage}/${subjectId}/${fileName}`;
    const fileUrl = apiUrl(owner, repo, branch, `data/${path}`);
    if (pathsInManifest(manifest).includes(path)) {
      version++;
      continue;
    }
    const existing = await githubRequest(fileUrl, token);
    if (existing.response.status === 404) return { path, version };
    if (!existing.response.ok) throw githubError(existing.payload, 502);
    version++;
  }
  throw failure("No available filename could be found for this subject bank.", 409);
}

export async function previewBank(owner, repo, branch, token, bank) {
  const exam = bank?.exam;
  const stage = bank?.stage;
  const subjectId = bank?.subject?.id;
  if (!ID.test(exam || "") || !ID.test(stage || "") || !ID.test(subjectId || ""))
    throw failure("Use valid exam, stage, and subject IDs.", 400);
  const { manifest } = await readIndex(owner, repo, branch, token);
  return (await findSubjectPath(owner, repo, branch, token, manifest, exam, stage, subjectId)).path;
}

async function createSubjectBank(owner, repo, branch, token, bank) {
  const exam = bank?.exam;
  const stage = bank?.stage;
  const subjectId = bank?.subject?.id;
  if (
    !ID.test(exam || "") ||
    !ID.test(stage || "") ||
    !ID.test(subjectId || "") ||
    !bank?.subject ||
    typeof bank.subject.en !== "string" ||
    typeof bank.subject.hi !== "string" ||
    !bank.subject.en.trim() ||
    !Array.isArray(bank.topics) ||
    !bank.topics.length
  ) throw failure("Add a valid exam, stage, subject and at least one topic.", 400);

  const topicIds = new Set();
  for (const topic of bank.topics) {
    if (
      !ID.test(topic?.id || "") ||
      topicIds.has(topic.id) ||
      typeof topic?.name?.en !== "string" ||
      typeof topic?.name?.hi !== "string" ||
      !topic.name.en.trim()
    ) throw failure("Add a valid, unique ID and name to every topic.", 400);
    topicIds.add(topic.id);
    validateBankQuestions(topic.questions);
  }

  const index = await readIndex(owner, repo, branch, token);
  const subjectTopics = index.manifest[exam]?.[stage]?.[subjectId] || {};
  const { path, version } = await findSubjectPath(
    owner,
    repo,
    branch,
    token,
    index.manifest,
    exam,
    stage,
    subjectId,
  );
  const fileUrl = apiUrl(owner, repo, branch, `data/${path}`);

  const savedBank = {
    ...bank,
    topics: bank.topics.map((topic) => ({ ...topic })),
  };
  const savedTopicIds = new Set(Object.keys(subjectTopics));
  for (const topic of savedBank.topics) {
    if (savedTopicIds.has(topic.id)) {
      const uploadVersion = String(version || 1).padStart(3, "0");
      let candidate = `${topic.id}-upload-${uploadVersion}`;
      let suffix = 2;
      while (savedTopicIds.has(candidate))
        candidate = `${topic.id}-upload-${uploadVersion}-${suffix++}`;
      topic.id = candidate;
    }
    savedTopicIds.add(topic.id);
  }

  const { response, payload } = await githubRequest(fileUrl, token, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      message: `Add subject question bank: ${subjectId}`,
      content: encodeContent(JSON.stringify(savedBank, null, 2)),
      branch,
    }),
  });
  if (!response.ok) throw githubError(payload, 502);

  index.manifest[exam] ||= {};
  index.manifest[exam][stage] ||= {};
  index.manifest[exam][stage][subjectId] ||= {};
  for (const topic of savedBank.topics)
    index.manifest[exam][stage][subjectId][topic.id] = path;
  await writeIndex(owner, repo, branch, token, index.manifest, index.sha);
  return path;
}

export async function createBank(owner, repo, branch, token, bank) {
  if (Array.isArray(bank?.topics))
    return createSubjectBank(owner, repo, branch, token, bank);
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
