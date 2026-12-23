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

const EXAM_STAGES_PATH = "data/exam-stages.json";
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

async function readTopic(owner, repo, branch, token, path) {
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
  return bank;
}

export async function listBankSummaries(owner, repo, branch, token) {
  const examDirectories = await listDirectory(owner, repo, branch, token, "");
  const banks = [];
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
          const bank = await readTopic(owner, repo, branch, token, path);
          const topics = Array.isArray(bank.topics)
            ? bank.topics
            : [{ id: bank.topic.id, name: bank.topic }];
          for (const topic of topics) {
            const subject = {
              id: bank.subject.id,
              name: bank.subject,
              topics: [{ id: topic.id, name: topic.name }],
            };
            banks.push({
              name: topic.name.en,
              path,
              topicId: topic.id,
              ...(Number.isInteger(bank.year) ? { year: bank.year } : {}),
              category: {
                exam: displayExam(bank.exam),
                stage: displayStage(bank.stage),
                subject: bank.subject.en,
                topic: topic.name.en,
              },
              subjects: [subject],
            });
          }
        }
      }
    }
  }
  return banks.sort((a, b) => a.path.localeCompare(b.path));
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

async function findSubjectPath(owner, repo, branch, token, exam, stage, subjectId) {
  const directoryPath = `${exam}/${stage}/${subjectId}`;
  const files = await listDirectory(owner, repo, branch, token, directoryPath);
  const fileNames = new Set(
    files.filter((file) => file.type === "file").map((file) => file.name),
  );
  let version = 0;
  while (version < 1000000) {
    const fileName = version === 0
      ? `${subjectId}.json`
      : `${String(version).padStart(3, "0")}-${subjectId}.json`;
    if (!fileNames.has(fileName))
      return { path: `${directoryPath}/${fileName}`, version, files };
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

  return path;
}
