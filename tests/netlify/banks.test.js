import { test } from "node:test";
import assert from "node:assert/strict";
import banksHandler from "../../netlify/functions/banks.js";
import {
  EXAM_PRESETS,
  EXAM_STAGE_PRESETS,
} from "../../shared/questionBankConstants.js";
import {
  decodeContent,
  encodeContent,
} from "../../netlify/functions/lib/githubClient.js";

const bank = {
  exam: "rrb-je",
  stage: "cbt-1",
  subject: { id: "mathematics", en: "Mathematics", hi: "गणित" },
  topic: { id: "number-system", en: "Number System", hi: "संख्या पद्धति" },
  questions: [{
    id: "je-cbt1-math-ns-001",
    label: "Q1",
    title: { en: "What is 2 + 2?", hi: "2 + 2 कितना है?" },
    options: [
      { key: "A", en: "2", hi: "२" },
      { key: "B", en: "3", hi: "३" },
      { key: "C", en: "4", hi: "४" },
      { key: "D", en: "5", hi: "५" },
    ],
    answers: ["C"],
    explanation: { en: "Add the two values.", hi: "दोनों संख्याओं को जोड़ें।" },
  }],
};
const topicPath = "rrb-je/cbt-1/mathematics/number-system.json";
const subjectBank = {
  exam: "rrb-je",
  stage: "cbt-1",
  subject: { id: "mathematics", en: "Mathematics", hi: "गणित" },
  topics: [
    {
      id: "algebra",
      name: { en: "Algebra", hi: "बीजगणित" },
      questions: [{
        id: "algebra-1",
        label: "Q1",
        title: { en: "What is 2 + 2?", hi: "2 + 2 कितना है?" },
        options: [
          { key: "A", en: "3", hi: "३" },
          { key: "B", en: "4", hi: "४" },
        ],
        answers: ["B"],
        explanation: { en: "Add both values.", hi: "दोनों संख्याओं को जोड़ें।" },
      }],
    },
    {
      id: "geometry",
      name: { en: "Geometry", hi: "ज्यामिति" },
      questions: [{
        id: "geometry-1",
        label: "Q2",
        title: { en: "How many sides has a triangle?", hi: "त्रिभुज की कितनी भुजाएँ होती हैं?" },
        options: [
          { key: "A", en: "2", hi: "२" },
          { key: "B", en: "3", hi: "३" },
        ],
        answers: ["B"],
        explanation: { en: "A triangle has three sides.", hi: "त्रिभुज की तीन भुजाएँ होती हैं।" },
      }],
    },
  ],
};
const questionOnlyTopic = {
  subject: { id: "mathematics", en: "Mathematics", hi: "" },
  topic: { id: "algebra", name: { en: "Algebra", hi: "" } },
  questions: [{
    id: "question-1",
    label: "Q1",
    title: { en: "What is 2 + 2?", hi: "2 + 2 कितना है?" },
    options: [
      { key: "A", en: "3", hi: "३" },
      { key: "B", en: "4", hi: "४" },
    ],
    answers: ["B"],
    explanation: { en: "", hi: "" },
  }],
};

function githubResponse(payload, status = 200) {
  return new Response(payload === null ? null : JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function createFiles(examStages = EXAM_STAGE_PRESETS, entries = []) {
  return new Map([
    ["data/exam-stages.json", JSON.stringify(examStages)],
    ...entries.map(([path, content]) => [
      `data/${path}`,
      typeof content === "string" ? content : JSON.stringify(content),
    ]),
  ]);
}

function githubMock(files, t, rawFiles = new Map()) {
  const requests = [];
  const originalFetch = globalThis.fetch;
  const originalEnv = Object.fromEntries(
    ["GITHUB_TOKEN", "GITHUB_OWNER", "GITHUB_REPO", "GITHUB_BRANCH"]
      .map((key) => [key, process.env[key]]),
  );
  Object.assign(process.env, {
    GITHUB_TOKEN: "test-token",
    GITHUB_OWNER: "test-owner",
    GITHUB_REPO: "test-repo",
    GITHUB_BRANCH: "main",
  });
  globalThis.fetch = async (url, options = {}) => {
    const requestUrl = new URL(url);
    if (requestUrl.origin === "https://raw.githubusercontent.com") {
      const contents = rawFiles.get(String(url));
      return contents === undefined
        ? githubResponse(null, 404)
        : new Response(contents);
    }

    const path = decodeURIComponent(
      requestUrl.pathname.split("/contents/")[1] || "",
    );
    requests.push({ path, method: options.method || "GET" });
    if (options.method === "PUT") {
      const update = JSON.parse(options.body);
      files.set(path, decodeContent(update.content));
      return githubResponse({ content: { sha: `updated-${path}` } });
    }
    if (files.has(path)) {
      const contents = files.get(path);
      return githubResponse({
        content: encodeContent(contents),
        encoding: "base64",
        sha: `sha-${path}`,
        size: Buffer.byteLength(contents),
      });
    }

    const prefix = `${path.replace(/\/$/, "")}/`;
    const children = new Map();
    for (const filePath of files.keys()) {
      if (!filePath.startsWith(prefix)) continue;
      const remainder = filePath.slice(prefix.length);
      const [name, ...rest] = remainder.split("/");
      children.set(name, rest.length ? "dir" : "file");
    }
    if (children.size) {
      return githubResponse([...children].map(([name, type]) => ({
        name,
        type,
      })));
    }
    return githubResponse(null, 404);
  };

  t.after(() => {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  return requests;
}

function requestBankFunction(query, method = "GET", body) {
  return banksHandler(new Request(`https://mcqpad.test/.netlify/functions/banks${query}`, {
    method,
    ...(body ? {
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    } : {}),
  }));
}

test("GitHub content encoding preserves Hindi UTF-8 text", () => {
  const text = JSON.stringify({ question: { en: "Solve x + 2 = 5.", hi: "x + 2 = 5 हल करें।" } });
  assert.equal(decodeContent(encodeContent(text)), text);
});

test("builds an index for existing banks when the index is missing", async (t) => {
  const files = createFiles(EXAM_STAGE_PRESETS, [[topicPath, bank]]);
  githubMock(files, t);
  const response = await requestBankFunction("?action=list");
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(data.exams, EXAM_PRESETS);
  assert.deepEqual(data.banks.map((item) => item.path), [topicPath]);
  assert.equal(data.banks[0].name, "Number System");
  assert.equal(data.banks[0].category.exam, "RRB JE");
  assert.equal(data.banks[0].category.stage, "CBT 1");
  assert.deepEqual(
    JSON.parse(files.get("data/index.json"))["rrb-je"]["cbt-1"].mathematics["number-system"],
    {
      path: topicPath,
      topicName: { en: bank.topic.en, hi: bank.topic.hi },
      subjectName: bank.subject,
    },
  );
});

test("checks indexed bank files without fetching their question content", async (t) => {
  const index = {
    "rrb-je": {
      "cbt-1": {
        mathematics: {
          "number-system": {
            path: topicPath,
            topicName: { en: bank.topic.en, hi: bank.topic.hi },
            subjectName: bank.subject,
            year: 2024,
          },
        },
      },
    },
  };
  const files = createFiles(EXAM_STAGE_PRESETS, [
    [topicPath, { ...bank, year: 2024 }],
    ["index.json", index],
  ]);
  const requests = githubMock(files, t);
  const response = await requestBankFunction("?action=list");
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(data.banks.map((item) => item.path), [topicPath]);
  assert.equal(data.banks[0].year, 2024);
  assert.deepEqual(
    requests.map(({ path }) => path).sort(),
    [
      "data/exam-stages.json",
      "data/index.json",
      "data/question-banks",
      "data/rrb-je/cbt-1/mathematics",
    ],
  );
});

test("removes deleted bank files and empty exams from the index", async (t) => {
  const deletedPath = "rrb-je/cbt-1/mathematics/deleted.json";
  const index = {
    "rrb-je": {
      "cbt-1": {
        mathematics: {
          "number-system": {
            path: topicPath,
            topicName: { en: bank.topic.en, hi: bank.topic.hi },
            subjectName: bank.subject,
          },
          deleted: {
            path: deletedPath,
            topicName: { en: "Deleted", hi: "" },
            subjectName: bank.subject,
          },
        },
      },
    },
  };
  const files = createFiles(EXAM_STAGE_PRESETS, [["index.json", index]]);
  githubMock(files, t);

  const response = await requestBankFunction("?action=list");
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(data.banks, []);
  assert.deepEqual(JSON.parse(files.get("data/index.json")), {});
});

test("upgrades path-only indexes with current bank display metadata", async (t) => {
  const index = {
    "rrb-je": {
      "cbt-1": {
        mathematics: {
          "number-system": topicPath,
        },
      },
    },
  };
  const files = createFiles(EXAM_STAGE_PRESETS, [
    [topicPath, bank],
    ["index.json", index],
  ]);
  githubMock(files, t);
  const response = await requestBankFunction("?action=list");
  assert.equal(response.status, 200);
  assert.equal((await response.json()).banks[0].name, "Number System");
  assert.deepEqual(
    JSON.parse(files.get("data/index.json"))["rrb-je"]["cbt-1"].mathematics["number-system"],
    {
      path: topicPath,
      topicName: { en: bank.topic.en, hi: bank.topic.hi },
      subjectName: bank.subject,
    },
  );
});

test("loads an existing bank directly and rejects a missing file", async (t) => {
  const files = createFiles(EXAM_STAGE_PRESETS, [[topicPath, bank]]);
  githubMock(files, t);
  const response = await requestBankFunction(
    `?action=load&path=${encodeURIComponent(topicPath)}`,
  );
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).bank, bank);

  const missing = await requestBankFunction(
    "?action=load&path=rrb-je%2Fcbt-1%2Fmathematics%2Fmissing.json",
  );
  assert.equal(missing.status, 404);
});

test("loads a large topic bank using its raw GitHub download URL", async (t) => {
  const rawUrl = `https://raw.githubusercontent.com/test-owner/test-repo/main/data/${topicPath}`;
  const files = createFiles();
  const rawFiles = new Map([[rawUrl, JSON.stringify(bank)]]);
  githubMock(files, t, rawFiles);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, options = {}) => {
    if (String(url) === rawUrl) {
      assert.equal(options.headers.authorization, "Bearer test-token");
      return new Response(rawFiles.get(rawUrl));
    }
    const requestUrl = new URL(url);
    if (requestUrl.pathname.endsWith(`/contents/data/${topicPath}`))
      return githubResponse({
        content: "",
        encoding: "none",
        download_url: rawUrl,
      });
    return originalFetch(url, options);
  };
  const response = await requestBankFunction(
    `?action=load&path=${encodeURIComponent(topicPath)}`,
  );
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).bank, bank);
});

test("saves a standalone topic file and updates the index", async (t) => {
  const files = createFiles();
  githubMock(files, t);
  const taggedBank = { ...bank, year: 2024 };
  const response = await requestBankFunction("", "POST", { bank: taggedBank });
  const data = await response.json();
  assert.equal(response.status, 201);
  assert.equal(data.path, topicPath);
  assert.deepEqual(JSON.parse(files.get(`data/${topicPath}`)), taggedBank);
  assert.deepEqual(
    JSON.parse(files.get("data/index.json"))["rrb-je"]["cbt-1"].mathematics["number-system"],
    {
      path: topicPath,
      topicName: { en: bank.topic.en, hi: bank.topic.hi },
      subjectName: bank.subject,
      year: 2024,
    },
  );

  const listing = await requestBankFunction("?action=list");
  assert.equal((await listing.json()).banks[0].year, 2024);
});

test("previews the first numbered subject filename when the folder is empty", async (t) => {
  const files = createFiles();
  githubMock(files, t);
  const response = await requestBankFunction("", "POST", {
    action: "preview",
    bank: subjectBank,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    path: "rrb-je/cbt-1/mathematics/001-mathematics.json",
  });
});

test("skips existing legacy and numbered subject filenames", async (t) => {
  const files = createFiles(EXAM_STAGE_PRESETS, [
    ["rrb-je/cbt-1/mathematics/mathematics.json", subjectBank],
    ["rrb-je/cbt-1/mathematics/001-mathematics.json", subjectBank],
    ["rrb-je/cbt-1/mathematics/002-mathematics.json", subjectBank],
  ]);
  githubMock(files, t);
  const response = await requestBankFunction("", "POST", {
    action: "preview",
    bank: subjectBank,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    path: "rrb-je/cbt-1/mathematics/003-mathematics.json",
  });
});

test("saves subject banks and versions repeated uploads by scanning folder contents", async (t) => {
  const subjectPath = "rrb-je/cbt-1/mathematics/001-mathematics.json";
  const nextSubjectPath = "rrb-je/cbt-1/mathematics/002-mathematics.json";
  const files = createFiles();
  githubMock(files, t);

  const taggedSubjectBank = { ...subjectBank, year: 2023 };
  const first = await requestBankFunction("", "POST", { bank: taggedSubjectBank });
  assert.equal(first.status, 201);
  assert.equal((await first.json()).path, subjectPath);
  assert.deepEqual(
    JSON.parse(files.get(`data/${subjectPath}`)).topics.map((topic) => topic.name.en),
    ["Algebra", "Geometry"],
  );

  const second = await requestBankFunction("", "POST", { bank: subjectBank });
  assert.equal(second.status, 201);
  assert.equal((await second.json()).path, nextSubjectPath);
  assert.deepEqual(
    JSON.parse(files.get(`data/${nextSubjectPath}`)).topics.map((topic) => topic.id),
    ["algebra-upload-002", "geometry-upload-002"],
  );
  const indexedTopics = JSON.parse(files.get("data/index.json"))["rrb-je"]["cbt-1"].mathematics;
  assert.equal(indexedTopics.algebra.path, subjectPath);
  assert.equal(indexedTopics.geometry.path, subjectPath);
  assert.equal(indexedTopics["algebra-upload-002"].path, nextSubjectPath);
  assert.equal(indexedTopics["geometry-upload-002"].path, nextSubjectPath);
  assert.equal(indexedTopics.algebra.year, 2023);
  const practiceIndex = JSON.parse(files.get("data/practice-index.json"));
  assert.deepEqual(
    practiceIndex.bankSubjects[0].topics.map(({ name }) => name).sort(),
    ["Algebra", "Geometry"],
  );
  assert.ok(practiceIndex.bankSubjects[0].topics.every(({ updatedAt }) => updatedAt));

  const listing = await requestBankFunction("?action=list");
  const listed = await listing.json();
  assert.equal(listing.status, 200);
  assert.equal(listed.banks.length, 4);
  assert.deepEqual(listed.banks.map((item) => item.year), [2023, 2023, undefined, undefined]);
  assert.deepEqual(
    listed.banks.map((item) => item.category.topic),
    ["Algebra", "Geometry", "Algebra", "Geometry"],
  );

  const loaded = await requestBankFunction(
    `?action=load&path=${encodeURIComponent(subjectPath)}`,
  );
  assert.equal(loaded.status, 200);
  assert.deepEqual(
    (await loaded.json()).bank,
    JSON.parse(files.get(`data/${subjectPath}`)),
  );
});

test("uploads, indexes, lists, and loads a bank", async (t) => {
  const files = createFiles();
  githubMock(files, t);
  const upload = await requestBankFunction("", "POST", { bank });
  assert.equal(upload.status, 201);
  assert.equal((await upload.json()).path, topicPath);
  assert.equal(
    JSON.parse(files.get("data/index.json"))["rrb-je"]["cbt-1"].mathematics["number-system"].path,
    topicPath,
  );
  assert.equal(
    JSON.parse(files.get("data/practice-index.json")).bankSubjects[0].topics[0].name,
    "Number System",
  );

  const listing = await requestBankFunction("?action=list");
  const listed = await listing.json();
  assert.equal(listing.status, 200);
  assert.ok(listed.banks.some((saved) => saved.path === topicPath));

  const loaded = await requestBankFunction(
    `?action=load&path=${encodeURIComponent(topicPath)}`,
  );
  assert.equal(loaded.status, 200);
  assert.deepEqual((await loaded.json()).bank, bank);
});

test("appends questions into one unique subject/topic bank without exam-stage metadata", async (t) => {
  const files = createFiles();
  const requests = githubMock(files, t);

  const first = await requestBankFunction("", "POST", {
    action: "append-topic",
    bank: questionOnlyTopic,
  });
  assert.equal(first.status, 201);
  assert.equal((await first.json()).path, "question-banks/mathematics.json");

  const secondTopicQuestions = {
    ...questionOnlyTopic,
    topic: { ...questionOnlyTopic.topic, id: "algebra-alternate" },
    questions: [{
      ...questionOnlyTopic.questions[0],
      title: { en: "What is 3 + 2?", hi: "3 + 2 कितना है?" },
    }],
  };
  const second = await requestBankFunction("", "POST", {
    action: "append-topic",
    bank: secondTopicQuestions,
  });
  assert.equal(second.status, 201);
  assert.equal((await second.json()).questionCount, 2);

  const saved = JSON.parse(files.get("data/question-banks/mathematics.json"));
  assert.equal(saved.topics.length, 1);
  assert.equal(saved.topics[0].name.en, "Algebra");
  assert.deepEqual(saved.topics[0].questions.map((question) => question.id), [
    "question-1",
    "question-2",
  ]);
  assert.deepEqual(saved.topics[0].questions.map((question) => question.label), [
    "Q1",
    "Q2",
  ]);
  const slugCollision = await requestBankFunction("", "POST", {
    action: "append-topic",
    bank: {
      ...questionOnlyTopic,
      topic: { ...questionOnlyTopic.topic, name: { en: "Algebra Basics", hi: "" } },
    },
  });
  assert.equal(slugCollision.status, 201);
  const withDistinctTopic = JSON.parse(files.get("data/question-banks/mathematics.json"));
  assert.deepEqual(withDistinctTopic.topics.map((topic) => topic.id), [
    "algebra",
    "algebra-2",
  ]);
  const practiceIndex = JSON.parse(files.get("data/practice-index.json"));
  assert.deepEqual(
    practiceIndex.bankSubjects[0].topics.map(({ name }) => name),
    ["Algebra", "Algebra Basics"],
  );
  assert.ok(practiceIndex.bankSubjects[0].topics.every(({ updatedAt }) => updatedAt));
  assert.ok(requests.some(({ path, method }) =>
    path === "data/practice-index.json" && method === "PUT"));
  assert.equal(requests.some(({ path }) => path === "data/exam-stages.json"), false);

  const listing = await requestBankFunction("?action=list");
  const banks = (await listing.json()).banks;
  assert.equal(banks.length, 1);
  assert.equal(banks[0].category.subject, "Mathematics");
  assert.equal(banks[0].subjects[0].topics.length, 2);

  const loaded = await requestBankFunction(
    "?action=load&path=question-banks%2Fmathematics.json",
  );
  assert.deepEqual((await loaded.json()).bank, withDistinctTopic);
});

test("refuses to remove an exam with banks in its data folders", async (t) => {
  const files = createFiles(EXAM_STAGE_PRESETS, [[topicPath, bank]]);
  githubMock(files, t);
  const response = await requestBankFunction("?action=exam&name=RRB JE", "DELETE");
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /saved topic question banks/);
});

test("removes an unused exam from the existing exam-stage catalog", async (t) => {
  const files = createFiles(EXAM_STAGE_PRESETS);
  githubMock(files, t);
  const response = await requestBankFunction("?action=exam&name=RRB JE", "DELETE");
  const data = await response.json();
  assert.equal(response.status, 200);
  const updatedStages = JSON.parse(files.get("data/exam-stages.json"));
  assert.equal(Object.hasOwn(updatedStages, "RRB JE"), false);
  assert.deepEqual(data.exams, EXAM_PRESETS.filter((exam) => exam !== "RRB JE"));
});

test("restores the default exam-stage catalog", async (t) => {
  const files = createFiles({ "RRB JE": ["CBT 1"] });
  githubMock(files, t);
  const response = await requestBankFunction("?action=restore-exams", "POST");
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).exams, EXAM_PRESETS);
  assert.deepEqual(JSON.parse(files.get("data/exam-stages.json")), EXAM_STAGE_PRESETS);
});

test("rejects a bank for an exam absent from the current catalog", async (t) => {
  const files = createFiles({ "RRB JE": EXAM_STAGE_PRESETS["RRB JE"] });
  githubMock(files, t);
  const response = await requestBankFunction("", "POST", {
    bank: { ...bank, exam: "rrb-ntpc-graduate" },
  });
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /no longer available/);
});
