import {
  EXAM_PRESETS,
  EXAM_STAGE_PRESETS,
  STAGE_PRESETS,
} from "../../../shared/questionBankConstants.js";
import {
  apiUrl,
  decodeContent,
  encodeContent,
  githubError,
  githubRequest,
} from "./githubClient.js";
import {
  bankSubjectsFromSummaries,
  mergeBankTopics,
  readPracticeCatalog,
  updatePracticeIndex,
} from "./practiceIndex.js";

const EXAM_STAGES_PATH = "data/exam-stages.json";
const INDEX_PATH = "data/index.json";
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LEGACY_EXAM_IDS = {
  "RRB JE": "rrb-je",
  "RRB NTPC (Graduate)": "rrb-ntpc-graduate",
  "RRB NTPC (Undergraduate)": "rrb-ntpc-undergraduate",
  "RRB ALP": "rrb-alp",
  "RRB Technician (Grade I Signal)": "rrb-technician",
  "RRB Technician (Grade III)": "rrb-technician",
  "RRB Group D": "rrb-group-d",
  "RRB Section Controller": "rrb-section-controller",
};

function failure(message, status = 502) {
  return Object.assign(new Error(message), { status });
}

function validateIndexEntry(entry, exam, stage, subject, topic) {
  const path = typeof entry === "string" ? entry : entry?.path;
  const legacyPath = `${exam}/${stage}/${subject}/${topic}.json`;
  const subjectPath = typeof path === "string" &&
    path.startsWith(`${exam}/${stage}/${subject}/`) &&
    new RegExp(`^(?:\\d{3,}-)?${subject}\\.json$`).test(
      path.slice(`${exam}/${stage}/${subject}/`.length),
    );
  if (typeof path !== "string" || (path !== legacyPath && !subjectPath))
    throw failure("The question bank index contains an invalid topic path.");

  if (typeof entry === "string") return;
  if (
    !entry || typeof entry !== "object" || Array.isArray(entry) ||
    typeof entry.topicName?.en !== "string" || !entry.topicName.en.trim() ||
    typeof entry.topicName?.hi !== "string" ||
    typeof entry.subjectName?.en !== "string" || !entry.subjectName.en.trim() ||
    typeof entry.subjectName?.hi !== "string" ||
    (entry.year !== undefined && !Number.isInteger(entry.year))
  ) throw failure("The question bank index contains invalid display information.");
}

function validateIndex(index) {
  if (!index || typeof index !== "object" || Array.isArray(index))
    throw failure("The question bank index is damaged. Please contact the site administrator.");
  for (const [exam, stages] of Object.entries(index)) {
    if (!ID.test(exam) || !stages || typeof stages !== "object" || Array.isArray(stages))
      throw failure("The question bank index is damaged. Please contact the site administrator.");
    for (const [stage, subjects] of Object.entries(stages)) {
      if (!ID.test(stage) || !subjects || typeof subjects !== "object" || Array.isArray(subjects))
        throw failure("The question bank index is damaged. Please contact the site administrator.");
      for (const [subject, topics] of Object.entries(subjects)) {
        if (!ID.test(subject) || !topics || typeof topics !== "object" || Array.isArray(topics))
          throw failure("The question bank index is damaged. Please contact the site administrator.");
        for (const [topic, entry] of Object.entries(topics)) {
          if (!ID.test(topic))
            throw failure("The question bank index contains an invalid topic ID.");
          validateIndexEntry(entry, exam, stage, subject, topic);
        }
      }
    }
  }
  return index;
}

async function readIndex(owner, repo, branch, token) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, INDEX_PATH),
    token,
  );
  if (response.status === 404) return { index: {}, sha: null, exists: false };
  if (!response.ok) throw githubError(payload, 502);
  if (typeof payload?.sha !== "string")
    throw failure("We couldn't read the question bank index.");
  let content;
  if (typeof payload.content === "string") {
    content = decodeContent(payload.content);
  } else if (payload.encoding === "none") {
    let downloadUrl;
    try {
      downloadUrl = new URL(payload.download_url);
    } catch {
      throw failure("We couldn't download the question bank index.");
    }
    if (downloadUrl.origin !== "https://raw.githubusercontent.com")
      throw failure("We couldn't download the question bank index.");
    const download = await fetch(downloadUrl, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!download.ok)
      throw failure("We couldn't download the question bank index.");
    content = await download.text();
  } else {
    throw failure("We couldn't read the question bank index.");
  }
  let index;
  try {
    index = JSON.parse(content);
  } catch {
    throw failure("The question bank index can't be opened. Please contact the site administrator.");
  }
  return { index: validateIndex(index), sha: payload.sha, exists: true };
}

async function writeIndex(owner, repo, branch, token, index, sha) {
  validateIndex(index);
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, INDEX_PATH),
    token,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        message: "Update saved question bank index",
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

function validateExamStages(examStages) {
  if (!examStages || typeof examStages !== "object" || Array.isArray(examStages))
    throw failure("The exam and stage list is damaged. Please contact the site administrator.");
  for (const [exam, stages] of Object.entries(examStages)) {
    if (
      !EXAM_PRESETS.includes(exam) ||
      !Array.isArray(stages) ||
      !stages.length ||
      stages.some((stage) => typeof stage !== "string" || !stage.trim())
    ) throw failure("The exam and stage list is damaged. Please contact the site administrator.");
  }
  return examStages;
}

async function readExamStages(owner, repo, branch, token) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, EXAM_STAGES_PATH),
    token,
  );
  if (!response.ok) throw githubError(payload, 502);
  if (typeof payload?.content !== "string" || typeof payload?.sha !== "string")
    throw failure("We couldn't read the exam and stage list.");
  let examStages;
  try {
    examStages = JSON.parse(decodeContent(payload.content));
  } catch {
    throw failure("The exam and stage list can't be opened. Please contact the site administrator.");
  }
  return { examStages: validateExamStages(examStages), sha: payload.sha };
}

async function writeExamStages(owner, repo, branch, token, examStages, sha) {
  const body = {
    message: "Update available exams and stages",
    content: encodeContent(JSON.stringify(examStages, null, 2)),
    branch,
    ...(sha ? { sha } : {}),
  };
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, EXAM_STAGES_PATH),
    token,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
  );
  if (!response.ok) throw githubError(payload, 502);
}

async function listDirectory(owner, repo, branch, token, path) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, `data/${path}`),
    token,
  );
  if (response.status === 404) return [];
  if (!response.ok) throw githubError(payload, 502);
  if (!Array.isArray(payload))
    throw failure("We couldn't list saved question bank files.");
  return payload.filter((entry) =>
    entry &&
    typeof entry.name === "string" &&
    (entry.type === "dir" || entry.type === "file"),
  );
}

function isSubjectFilePath(path, exam, stage, subject) {
  const prefix = `${exam}/${stage}/${subject}/`;
  return path.startsWith(prefix) &&
    new RegExp(`^(?:\\d{3,}-)?${subject}\\.json$`).test(path.slice(prefix.length));
}

function bankTopics(bank) {
  return Array.isArray(bank.topics)
    ? bank.topics
    : [bank.topic];
}

function topicIndexEntry(bank, path, topicId) {
  const topic = bankTopics(bank).find((item) => item?.id === topicId);
  if (!topic)
    throw failure("The subject file does not contain a topic listed in the index.");
  const topicName = topic.name || topic;
  return {
    path,
    topicName: { en: topicName.en, hi: topicName.hi },
    subjectName: bank.subject,
    ...(Number.isInteger(bank.year) ? { year: bank.year } : {}),
  };
}

function addBankToIndex(index, bank, path) {
  const exam = bank.exam;
  const stage = bank.stage;
  const subject = bank.subject?.id;
  const topics = bankTopics(bank);
  for (const topic of topics) {
    const topicName = topic?.name || topic;
    if (
      !topic?.id ||
      typeof topicName?.en !== "string" ||
      typeof topicName?.hi !== "string"
    )
      throw failure("The uploaded bank has invalid topic details.", 400);
    index[exam] ||= {};
    index[exam][stage] ||= {};
    index[exam][stage][subject] ||= {};
    index[exam][stage][subject][topic.id] = topicIndexEntry(bank, path, topic.id);
  }
  return index;
}

async function updateBankIndex(owner, repo, branch, token, bank, path) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      let { index, sha, exists } = await readIndex(owner, repo, branch, token);
      if (!exists)
        index = await scanBankIndex(owner, repo, branch, token);
      addBankToIndex(index, bank, path);
      await writeIndex(owner, repo, branch, token, index, sha);
      return;
    } catch (error) {
      if ((error.status === 409 || error.status === 422) && attempt < 2)
        continue;
      throw failure(
        `The bank was uploaded, but the saved-bank index couldn't be updated. ${error.message}`,
        502,
      );
    }
  }
  throw failure(
    "The bank was uploaded, but the saved-bank index couldn't be updated after concurrent changes.",
    502,
  );
}

function bankSummariesFromIndex(index) {
  const banks = [];
  for (const [exam, stages] of Object.entries(index)) {
    for (const [stage, subjects] of Object.entries(stages)) {
      for (const [subjectId, topics] of Object.entries(subjects)) {
        for (const [topicId, entry] of Object.entries(topics)) {
          if (typeof entry === "string") continue;
          const subject = {
            id: subjectId,
            name: entry.subjectName,
            topics: [{ id: topicId, name: entry.topicName }],
          };
          banks.push({
            name: entry.topicName.en,
            path: entry.path,
            topicId,
            ...(Number.isInteger(entry.year) ? { year: entry.year } : {}),
            category: {
              exam: displayExam(exam),
              stage: displayStage(stage),
              subject: entry.subjectName.en,
              topic: entry.topicName.en,
            },
            subjects: [subject],
          });
        }
      }
    }
  }
  return banks.sort((a, b) => a.path.localeCompare(b.path));
}

async function scanBankIndex(owner, repo, branch, token) {
  const examDirectories = await listDirectory(owner, repo, branch, token, "");
  const index = {};
  for (const examDirectory of examDirectories) {
    if (examDirectory.type !== "dir" || !ID.test(examDirectory.name)) continue;
    const exam = displayExam(examDirectory.name);
    if (!EXAM_PRESETS.includes(exam)) continue;
    const stageDirectories = await listDirectory(
      owner,
      repo,
      branch,
      token,
      examDirectory.name,
    );
    for (const stageDirectory of stageDirectories) {
      if (stageDirectory.type !== "dir" || !ID.test(stageDirectory.name)) continue;
      const stage = displayStage(stageDirectory.name);
      if (!EXAM_STAGE_PRESETS[exam]?.includes(stage)) continue;
      const subjectDirectories = await listDirectory(
        owner,
        repo,
        branch,
        token,
        `${examDirectory.name}/${stageDirectory.name}`,
      );
      for (const subjectDirectory of subjectDirectories) {
        if (subjectDirectory.type !== "dir" || !ID.test(subjectDirectory.name)) continue;
        const directoryPath =
          `${examDirectory.name}/${stageDirectory.name}/${subjectDirectory.name}`;
        const files = await listDirectory(
          owner,
          repo,
          branch,
          token,
          directoryPath,
        );
        for (const file of files) {
          if (file.type !== "file" || !file.name.endsWith(".json")) continue;
          const path = `${directoryPath}/${file.name}`;
          addBankToIndex(
            index,
            await readTopic(owner, repo, branch, token, path),
            path,
          );
        }
      }
    }
  }
  return index;
}

async function readTopic(owner, repo, branch, token, path, includeSha = false) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, `data/${path}`),
    token,
  );
  if (!response.ok) throw response.status === 404
    ? failure("We couldn't find that topic question bank. Refresh the list and try again.", 404)
    : githubError(payload, 502);
  let content;
  if (payload?.encoding === "none") {
    let downloadUrl;
    try {
      downloadUrl = new URL(payload.download_url);
    } catch {
      throw failure("We couldn't download that topic question bank.");
    }
    if (downloadUrl.origin !== "https://raw.githubusercontent.com")
      throw failure("We couldn't download that topic question bank.");
    const download = await fetch(downloadUrl, {
      headers: { authorization: `Bearer ${token}` },
    });
    if (!download.ok) throw download.status === 404
      ? failure("We couldn't find that topic question bank. Refresh the list and try again.", 404)
      : failure("We couldn't download that topic question bank.");
    content = await download.text();
  } else if (typeof payload?.content === "string") {
    content = decodeContent(payload.content);
  } else {
    throw failure("We couldn't open that topic question bank.");
  }

  let bank;
  try {
    bank = JSON.parse(content);
  } catch {
    throw failure("That topic question bank can't be opened because its file is damaged.");
  }

  if (/^question-banks\/[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(path)) {
    const subjectId = path.slice("question-banks/".length, -".json".length);
    if (
      bank?.subject?.id !== subjectId ||
      typeof bank.subject.en !== "string" ||
      typeof bank.subject.hi !== "string" ||
      !bank.subject.en.trim() ||
      !Array.isArray(bank.topics) ||
      !bank.topics.length
    ) throw failure("That subject question bank is invalid.");
    const topicIds = new Set();
    const topicNames = new Set();
    for (const topic of bank.topics) {
      const nameKey = typeof topic?.name?.en === "string"
        ? topic.name.en.trim().toLocaleLowerCase()
        : "";
      if (
        !ID.test(topic?.id || "") ||
        topicIds.has(topic.id) ||
        typeof topic?.name?.en !== "string" ||
        typeof topic?.name?.hi !== "string" ||
        !topic.name.en.trim() ||
        topicNames.has(nameKey)
      ) throw failure("That subject question bank contains duplicate or invalid topics.");
      topicIds.add(topic.id);
      topicNames.add(nameKey);
      validateBankQuestions(topic.questions);
    }
    return includeSha ? { bank, sha: payload.sha } : bank;
  }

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
    ) throw failure("That topic file does not match its data folder path.");
  }
  return includeSha ? { bank, sha: payload.sha } : bank;
}

export async function listBankSummaries(owner, repo, branch, token) {
  let { index, sha, exists } = await readIndex(owner, repo, branch, token);
  if (!exists) {
    index = await scanBankIndex(owner, repo, branch, token);
    await writeIndex(owner, repo, branch, token, index, sha);
  } else {
    const entriesByDirectory = new Map();
    for (const [exam, stages] of Object.entries(index)) {
      for (const [stage, subjects] of Object.entries(stages)) {
        for (const [subject, topics] of Object.entries(subjects)) {
          for (const [topic, entry] of Object.entries(topics)) {
            const path = typeof entry === "string" ? entry : entry.path;
            const directory = path.slice(0, path.lastIndexOf("/"));
            const entries = entriesByDirectory.get(directory) || [];
            entries.push({ exam, stage, subject, topic, path });
            entriesByDirectory.set(directory, entries);
          }
        }
      }
    }
    let changed = false;
    const banksByPath = new Map();
    for (const [directory, entries] of entriesByDirectory) {
      const files = await listDirectory(owner, repo, branch, token, directory);
      const fileNames = new Set(
        files.filter((file) => file.type === "file").map((file) => file.name),
      );
      for (const entry of entries) {
        const indexedTopics = index[entry.exam][entry.stage][entry.subject];
        if (!fileNames.has(entry.path.slice(directory.length + 1))) {
          delete indexedTopics[entry.topic];
          changed = true;
          continue;
        }
        if (typeof indexedTopics[entry.topic] === "string") {
          let bank = banksByPath.get(entry.path);
          if (!bank) {
            bank = await readTopic(owner, repo, branch, token, entry.path);
            banksByPath.set(entry.path, bank);
          }
          indexedTopics[entry.topic] = topicIndexEntry(bank, entry.path, entry.topic);
          changed = true;
        }
      }
    }
    for (const [exam, stages] of Object.entries(index)) {
      for (const [stage, subjects] of Object.entries(stages)) {
        for (const [subject, topics] of Object.entries(subjects)) {
          if (!Object.keys(topics).length) {
            delete subjects[subject];
            changed = true;
          }
        }
        if (!Object.keys(subjects).length) {
          delete stages[stage];
          changed = true;
        }
      }
      if (!Object.keys(stages).length) {
        delete index[exam];
        changed = true;
      }
    }
    if (changed) await writeIndex(owner, repo, branch, token, index, sha);
  }
  const uploadedBanks = await listDirectory(
    owner,
    repo,
    branch,
    token,
    "question-banks",
  );
  const subjectBanks = [];
  for (const file of uploadedBanks) {
    if (
      file.type !== "file" ||
      !/^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(file.name)
    ) continue;
    const path = `question-banks/${file.name}`;
    const bank = await readTopic(owner, repo, branch, token, path);
    subjectBanks.push({
      name: bank.subject.en,
      path,
      category: { subject: bank.subject.en },
      subjects: [{
        id: bank.subject.id,
        name: bank.subject,
        topics: bank.topics.map(({ id, name }) => ({ id, name })),
      }],
    });
  }
  return [...bankSummariesFromIndex(index), ...subjectBanks]
    .sort((a, b) => a.path.localeCompare(b.path));
}

async function updatePracticeBankIndex(
  owner,
  repo,
  branch,
  token,
  subject,
  topics,
  path,
) {
  const catalog = await readPracticeCatalog(owner, repo, branch, token);
  const initialize = async () => ({
    version: 1,
    initialized: true,
    catalogExists: catalog.exists,
    catalogSha: catalog.sha,
    subjects: catalog.subjects,
    bankSubjects: bankSubjectsFromSummaries(
      await listBankSummaries(owner, repo, branch, token),
    ),
  });
  try {
    await updatePracticeIndex(
      owner,
      repo,
      branch,
      token,
      initialize,
      (index) => {
        index.catalogExists = catalog.exists;
        index.catalogSha = catalog.sha;
        index.subjects = catalog.subjects;
        mergeBankTopics(index, subject, topics, path);
      },
    );
  } catch (error) {
    throw failure(
      `The questions were saved, but the subject and topic index couldn't be updated. ${error.message}`,
      502,
    );
  }
}

export async function getExams(owner, repo, branch, token) {
  const { examStages } = await readExamStages(owner, repo, branch, token);
  return Object.keys(examStages);
}

export async function saveExams(owner, repo, branch, token, exams) {
  const { sha } = await readExamStages(owner, repo, branch, token);
  const examStages = {};
  for (const exam of exams) {
    if (!Object.hasOwn(EXAM_STAGE_PRESETS, exam))
      throw failure("Choose a valid exam.", 400);
    examStages[exam] = EXAM_STAGE_PRESETS[exam];
  }
  await writeExamStages(owner, repo, branch, token, examStages, sha);
}

async function hasExamBanks(owner, repo, branch, token, examIds) {
  for (const examId of examIds) {
    const stages = await listDirectory(owner, repo, branch, token, examId);
    for (const stage of stages) {
      if (stage.type !== "dir") continue;
      const subjects = await listDirectory(
        owner,
        repo,
        branch,
        token,
        `${examId}/${stage.name}`,
      );
      for (const subject of subjects) {
        if (subject.type !== "dir") continue;
        const files = await listDirectory(
          owner,
          repo,
          branch,
          token,
          `${examId}/${stage.name}/${subject.name}`,
        );
        if (files.some((file) => file.type === "file" && file.name.endsWith(".json")))
          return true;
      }
    }
  }
  return false;
}

export async function removeExam(owner, repo, branch, token, name) {
  const { examStages, sha } = await readExamStages(owner, repo, branch, token);
  if (!Object.hasOwn(examStages, name))
    throw failure("That exam has already been removed from the list.", 404);
  const examIds = [...new Set([slug(name), LEGACY_EXAM_IDS[name]])].filter(Boolean);
  if (await hasExamBanks(owner, repo, branch, token, examIds))
    throw failure("This exam still has saved topic question banks, so it can't be removed yet.", 409);
  delete examStages[name];
  await writeExamStages(owner, repo, branch, token, examStages, sha);
}

export async function loadBank(owner, repo, branch, token, path) {
  if (
    typeof path === "string" &&
    /^question-banks\/[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(path)
  ) return readTopic(owner, repo, branch, token, path);
  const parts = typeof path === "string" ? path.split("/") : [];
  const fileName = parts[3] || "";
  if (
    parts.length !== 4 ||
    parts.slice(0, 3).some((part) => !ID.test(part)) ||
    !/^(?:\d{3,}-)?[a-z0-9]+(?:-[a-z0-9]+)*\.json$/.test(fileName)
  )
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

export function previewQuestionTopic(bank) {
  const subjectId = bank?.subject?.id;
  if (
    !ID.test(subjectId || "") ||
    !ID.test(bank?.topic?.id || "") ||
    typeof bank?.subject?.en !== "string" ||
    !bank.subject.en.trim() ||
    typeof bank?.topic?.name?.en !== "string" ||
    !bank.topic.name.en.trim()
  ) throw failure("Choose a valid subject and topic.", 400);
  return `question-banks/${subjectId}.json`;
}

export async function appendQuestionTopic(owner, repo, branch, token, bank) {
  const path = previewQuestionTopic(bank);
  const { subject, topic, questions } = bank;
  if (
    typeof subject?.en !== "string" ||
    typeof subject?.hi !== "string" ||
    !subject.en.trim() ||
    !ID.test(topic?.id || "") ||
    typeof topic?.name?.en !== "string" ||
    typeof topic?.name?.hi !== "string" ||
    !topic.name.en.trim()
  ) throw failure("Choose a valid subject and topic.", 400);
  validateBankQuestions(questions);

  const files = await listDirectory(owner, repo, branch, token, "question-banks");
  const exists = files.some((file) => file.type === "file" && file.name === `${subject.id}.json`);
  const saved = exists
    ? await readTopic(owner, repo, branch, token, path, true)
    : {
      bank: { subject, topics: [] },
      sha: null,
    };
  if (
    saved.bank.subject.id !== subject.id ||
    saved.bank.subject.en.trim().toLocaleLowerCase() !== subject.en.trim().toLocaleLowerCase()
  ) throw failure("That subject ID is already used by a different subject.", 409);

  const topicKey = topic.name.en.trim().toLocaleLowerCase();
  let savedTopic = saved.bank.topics.find((item) =>
    item.name.en.trim().toLocaleLowerCase() === topicKey
  );
  if (!savedTopic) {
    const topicIds = new Set(saved.bank.topics.map((item) => item.id));
    let topicId = topic.id;
    let suffix = 2;
    while (topicIds.has(topicId)) topicId = `${topic.id}-${suffix++}`;
    savedTopic = { ...topic, id: topicId, questions: [] };
    saved.bank.topics.push(savedTopic);
  }

  const ids = new Set(savedTopic.questions.map((question) => question.id));
  let nextId = savedTopic.questions.length + 1;
  let nextLabel = savedTopic.questions.length + 1;
  for (const question of questions) {
    let id = question.id;
    if (ids.has(id)) {
      do {
        id = `question-${nextId++}`;
      } while (ids.has(id));
    }
    ids.add(id);
    const label = /^Q\d+$/i.test(question.label)
      ? `Q${nextLabel}`
      : question.label;
    nextLabel++;
    savedTopic.questions.push({ ...question, id, label });
  }

  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, `data/${path}`),
    token,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        message: `Add questions to ${subject.id}/${savedTopic.id}`,
        content: encodeContent(JSON.stringify(saved.bank, null, 2)),
        branch,
        ...(saved.sha ? { sha: saved.sha } : {}),
      }),
    },
  );
  if (!response.ok) throw githubError(payload, 502);
  await updatePracticeBankIndex(
    owner,
    repo,
    branch,
    token,
    subject,
    [savedTopic],
    path,
  );
  return { path, topic: savedTopic.name.en, questionCount: savedTopic.questions.length };
}

async function findSubjectPath(owner, repo, branch, token, exam, stage, subjectId) {
  const directoryPath = `${exam}/${stage}/${subjectId}`;
  const files = await listDirectory(owner, repo, branch, token, directoryPath);
  const fileNames = new Set(
    files.filter((file) => file.type === "file").map((file) => file.name),
  );
  let version = 1;
  while (version < 1000000) {
    const fileName = `${String(version).padStart(3, "0")}-${subjectId}.json`;
    if (!fileNames.has(fileName))
      return { path: `${directoryPath}/${fileName}`, version, files };
    version++;
  }
  throw failure("No available filename could be found for this subject bank.", 409);
}

export async function previewBank(owner, repo, branch, token, bank) {
  if (!bank?.exam && !bank?.stage) return previewQuestionTopic(bank);
  const exam = bank?.exam;
  const stage = bank?.stage;
  const subjectId = bank?.subject?.id;
  if (!ID.test(exam || "") || !ID.test(stage || "") || !ID.test(subjectId || ""))
    throw failure("Use valid exam, stage, and subject IDs.", 400);
  return (await findSubjectPath(owner, repo, branch, token, exam, stage, subjectId)).path;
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

  const { path, version, files } = await findSubjectPath(
    owner,
    repo,
    branch,
    token,
    exam,
    stage,
    subjectId,
  );
  const fileUrl = apiUrl(owner, repo, branch, `data/${path}`);

  const savedBank = {
    ...bank,
    topics: bank.topics.map((topic) => ({ ...topic })),
  };
  const savedTopicIds = new Set();
  for (const file of files) {
    if (file.type !== "file" || !file.name.endsWith(".json")) continue;
    const existingBank = await readTopic(
      owner,
      repo,
      branch,
      token,
      `${exam}/${stage}/${subjectId}/${file.name}`,
    );
    const existingTopics = Array.isArray(existingBank.topics)
      ? existingBank.topics
      : [existingBank.topic];
    for (const topic of existingTopics) {
      if (topic?.id) savedTopicIds.add(topic.id);
    }
  }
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

  await updateBankIndex(owner, repo, branch, token, savedBank, path);
  await updatePracticeBankIndex(
    owner,
    repo,
    branch,
    token,
    savedBank.subject,
    savedBank.topics,
    path,
  );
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
  const [exam, stage, subject, topicFile] = path.split("/");
  const fileUrl = apiUrl(owner, repo, branch, `data/${path}`);
  const existingFiles = await listDirectory(
    owner,
    repo,
    branch,
    token,
    `${exam}/${stage}/${subject}`,
  );
  if (existingFiles.some((file) => file.type === "file" && file.name === topicFile))
    throw failure("That topic file already exists. Choose a different topic ID.", 409);
  const existingTopicIds = new Set();
  for (const file of existingFiles) {
    if (file.type !== "file" || !file.name.endsWith(".json")) continue;
    const existingBank = await readTopic(
      owner,
      repo,
      branch,
      token,
      `${exam}/${stage}/${subject}/${file.name}`,
    );
    const topics = Array.isArray(existingBank.topics)
      ? existingBank.topics
      : [existingBank.topic];
    for (const existingTopic of topics) {
      if (existingTopic?.id) existingTopicIds.add(existingTopic.id);
    }
  }
  if (existingTopicIds.has(bank.topic.id))
    throw failure("That topic already has a question bank. Choose a different topic ID.", 409);

  const topic = bank.topic.id;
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

  await updateBankIndex(owner, repo, branch, token, bank, path);
  await updatePracticeBankIndex(
    owner,
    repo,
    branch,
    token,
    bank.subject,
    [{ name: bank.topic }],
    path,
  );
  return path;
}
