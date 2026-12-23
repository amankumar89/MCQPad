import { test } from "node:test";
import assert from "node:assert/strict";
import banksHandler from "../../netlify/functions/banks.js";
import { EXAM_PRESETS } from "../../shared/questionBankConstants.js";
import { decodeContent, encodeContent } from "../../netlify/functions/lib/githubClient.js";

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
const manifest = {
  "rrb-je": {
    "cbt-1": { mathematics: { "number-system": topicPath } },
    "cbt-2": {},
  },
  "rrb-ntpc-graduate": {},
  "rrb-ntpc-undergraduate": {},
  "rrb-alp": {},
  "rrb-technician": {},
  "rrb-section-controller": {},
  "rrb-group-d": {},
};

function githubResponse(payload, status = 200) {
  return new Response(payload === null ? null : JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function content(value, sha = "index-sha") {
  return { content: encodeContent(JSON.stringify(value)), sha };
}

function configureBankFunction(t, fetchMock) {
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
  globalThis.fetch = fetchMock;
  t.after(() => {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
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

test("lists standalone topic files using the nested manifest", async (t) => {
  configureBankFunction(t, async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/contents/data/index.json"))
      return githubResponse(content(manifest));
    if (path.endsWith(`/contents/data/${topicPath}`))
      return githubResponse(content(bank, "topic-sha"));
    assert.fail(`Unexpected GitHub request: ${url}`);
  });
  const response = await requestBankFunction("?action=list");
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(data.exams, EXAM_PRESETS);
  assert.deepEqual(data.banks.map((item) => item.path), [topicPath]);
  assert.equal(data.banks[0].name, "Number System");
  assert.equal(data.banks[0].category.exam, "RRB JE");
  assert.equal(data.banks[0].category.stage, "CBT 1");
});

test("loads only a topic registered in the manifest", async (t) => {
  configureBankFunction(t, async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/contents/data/index.json"))
      return githubResponse(content(manifest));
    if (path.endsWith(`/contents/data/${topicPath}`))
      return githubResponse(content(bank));
    assert.fail(`Unexpected GitHub request: ${url}`);
  });
  const response = await requestBankFunction(`?action=load&path=${encodeURIComponent(topicPath)}`);
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).bank, bank);
});

test("saves a standalone topic file and adds its path to index.json", async (t) => {
  let fileUpdate;
  let indexUpdate;
  configureBankFunction(t, async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/contents/data/index.json") && options.method === "PUT") {
      indexUpdate = JSON.parse(options.body);
      return githubResponse({ sha: "updated-index" });
    }
    if (path.endsWith("/contents/data/index.json"))
      return githubResponse(content({ ...manifest, "rrb-je": {} }));
    if (path.endsWith(`/contents/data/${topicPath}`) && options.method === "PUT") {
      fileUpdate = JSON.parse(options.body);
      return githubResponse({ sha: "topic-sha" });
    }
    if (path.endsWith(`/contents/data/${topicPath}`)) return githubResponse(null, 404);
    assert.fail(`Unexpected GitHub request: ${url}`);
  });
  const taggedBank = { ...bank, year: 2024 };
  const response = await requestBankFunction("", "POST", { bank: taggedBank });
  const data = await response.json();
  assert.equal(response.status, 201);
  assert.equal(data.path, topicPath);
  assert.deepEqual(JSON.parse(decodeContent(fileUpdate.content)), taggedBank);
  assert.equal(indexUpdate.sha, "index-sha");
  assert.deepEqual(
    JSON.parse(decodeContent(indexUpdate.content)),
    { ...manifest, "rrb-je": { "cbt-1": { mathematics: { "number-system": topicPath } } } },
  );
});

test("previews the next subject filename using existing indexed files", async (t) => {
  const subjectPath = "rrb-je/cbt-1/mathematics/mathematics.json";
  const occupiedManifest = {
    ...manifest,
    "rrb-je": {
      "cbt-1": { mathematics: { algebra: subjectPath } },
    },
  };
  configureBankFunction(t, async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/contents/data/index.json"))
      return githubResponse(content(occupiedManifest));
    if (path.endsWith("/contents/data/rrb-je/cbt-1/mathematics/001-mathematics.json"))
      return githubResponse(null, 404);
    assert.fail(`Unexpected GitHub request: ${url}`);
  });
  const response = await requestBankFunction("", "POST", {
    action: "preview",
    bank: subjectBank,
  });
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    path: "rrb-je/cbt-1/mathematics/001-mathematics.json",
  });
});

test("saves all subject topics together and versions repeated subject uploads", async (t) => {
  const subjectPath = "rrb-je/cbt-1/mathematics/mathematics.json";
  const nextSubjectPath = "rrb-je/cbt-1/mathematics/001-mathematics.json";
  let storedManifest = { ...manifest, "rrb-je": {} };
  const storedBanks = new Map();
  configureBankFunction(t, async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/contents/data/index.json") && options.method === "PUT") {
      const update = JSON.parse(options.body);
      storedManifest = JSON.parse(decodeContent(update.content));
      return githubResponse({ sha: "updated-index" });
    }
    if (path.endsWith("/contents/data/index.json"))
      return githubResponse(content(storedManifest));
    const filePath = [...storedBanks.keys(), subjectPath, nextSubjectPath]
      .find((candidate) => path.endsWith(`/contents/data/${candidate}`));
    if (!filePath) assert.fail(`Unexpected GitHub request: ${url}`);
    if (options.method === "PUT") {
      const update = JSON.parse(options.body);
      storedBanks.set(filePath, JSON.parse(decodeContent(update.content)));
      return githubResponse({ sha: "subject-sha" });
    }
    return storedBanks.has(filePath)
      ? githubResponse(content(storedBanks.get(filePath), "subject-sha"))
      : githubResponse(null, 404);
  });

  const first = await requestBankFunction("", "POST", { bank: subjectBank });
  assert.equal(first.status, 201);
  assert.equal((await first.json()).path, subjectPath);
  assert.deepEqual(storedBanks.get(subjectPath).topics.map((topic) => topic.name.en), [
    "Algebra",
    "Geometry",
  ]);
  assert.deepEqual(storedManifest["rrb-je"]["cbt-1"].mathematics, {
    algebra: subjectPath,
    geometry: subjectPath,
  });

  const second = await requestBankFunction("", "POST", { bank: subjectBank });
  assert.equal(second.status, 201);
  assert.equal((await second.json()).path, nextSubjectPath);
  assert.deepEqual(storedManifest["rrb-je"]["cbt-1"].mathematics, {
    algebra: subjectPath,
    geometry: subjectPath,
    "algebra-upload-001": nextSubjectPath,
    "geometry-upload-001": nextSubjectPath,
  });
  assert.deepEqual(
    storedBanks.get(nextSubjectPath).topics.map((topic) => topic.id),
    ["algebra-upload-001", "geometry-upload-001"],
  );

  const listing = await requestBankFunction("?action=list");
  const listed = await listing.json();
  assert.equal(listing.status, 200);
  assert.equal(listed.banks.length, 4);
  assert.deepEqual(
    listed.banks.map((item) => item.category.topic),
    ["Algebra", "Geometry", "Algebra", "Geometry"],
  );
  assert.deepEqual(
    new Set(listed.banks.map((item) => item.path)),
    new Set([subjectPath, nextSubjectPath]),
  );

  const loaded = await requestBankFunction(
    `?action=load&path=${encodeURIComponent(subjectPath)}`,
  );
  assert.equal(loaded.status, 200);
  assert.deepEqual((await loaded.json()).bank, storedBanks.get(subjectPath));
});

test("uploads a bank, lists it as saved, and loads it back", async (t) => {
  let storedManifest = { ...manifest, "rrb-je": {} };
  const storedBanks = new Map();
  configureBankFunction(t, async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/contents/data/index.json") && options.method === "PUT") {
      const update = JSON.parse(options.body);
      storedManifest = JSON.parse(decodeContent(update.content));
      return githubResponse({ sha: "updated-index" });
    }
    if (path.endsWith("/contents/data/index.json"))
      return githubResponse(content(storedManifest));
    if (path.endsWith(`/contents/data/${topicPath}`) && options.method === "PUT") {
      const update = JSON.parse(options.body);
      storedBanks.set(topicPath, JSON.parse(decodeContent(update.content)));
      return githubResponse({ sha: "topic-sha" });
    }
    if (path.endsWith(`/contents/data/${topicPath}`))
      return storedBanks.has(topicPath)
        ? githubResponse(content(storedBanks.get(topicPath), "topic-sha"))
        : githubResponse(null, 404);
    assert.fail(`Unexpected GitHub request: ${url}`);
  });

  const upload = await requestBankFunction("", "POST", { bank });
  assert.equal(upload.status, 201);
  assert.equal((await upload.json()).path, topicPath);

  const listing = await requestBankFunction("?action=list");
  const listedBanks = await listing.json();
  assert.equal(listing.status, 200);
  assert.ok(listedBanks.banks.some((saved) => saved.path === topicPath));

  const loaded = await requestBankFunction(`?action=load&path=${encodeURIComponent(topicPath)}`);
  assert.equal(loaded.status, 200);
  assert.deepEqual((await loaded.json()).bank, bank);
});

test("refuses to remove an exam that still contains topic banks", async (t) => {
  configureBankFunction(t, async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/contents/data/index.json"))
      return githubResponse(content(manifest));
    assert.fail(`Unexpected GitHub request: ${url}`);
  });
  const response = await requestBankFunction("?action=exam&name=RRB JE", "DELETE");
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /saved topic question banks/);
});

test("removes an unused exam from index.json using its current SHA", async (t) => {
  let indexUpdate;
  const emptyStageManifest = { ...manifest, "rrb-je": { "cbt-1": {} } };
  configureBankFunction(t, async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/contents/data/index.json") && options.method === "PUT") {
      indexUpdate = JSON.parse(options.body);
      return githubResponse({ sha: "updated-index" });
    }
    if (path.endsWith("/contents/data/index.json"))
      return githubResponse(content(emptyStageManifest));
    assert.fail(`Unexpected GitHub request: ${url}`);
  });
  const response = await requestBankFunction("?action=exam&name=RRB JE", "DELETE");
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(indexUpdate.sha, "index-sha");
  assert.deepEqual(JSON.parse(decodeContent(indexUpdate.content)), {
    "rrb-ntpc-graduate": {},
    "rrb-ntpc-undergraduate": {},
    "rrb-alp": {},
    "rrb-technician": {},
    "rrb-section-controller": {},
    "rrb-group-d": {},
  });
  assert.deepEqual(data.exams, EXAM_PRESETS.filter((exam) => exam !== "RRB JE"));
});

test("restores default exams by adding empty manifest entries", async (t) => {
  let indexUpdate;
  configureBankFunction(t, async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/contents/data/index.json") && options.method === "PUT") {
      indexUpdate = JSON.parse(options.body);
      return githubResponse({ sha: "updated-index" });
    }
    if (path.endsWith("/contents/data/index.json"))
      return githubResponse(content({ "rrb-je": {} }));
    assert.fail(`Unexpected GitHub request: ${url}`);
  });
  const response = await requestBankFunction("?action=restore-exams", "POST");
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).exams, EXAM_PRESETS);
  assert.deepEqual(
    JSON.parse(decodeContent(indexUpdate.content)),
    Object.fromEntries(EXAM_PRESETS.map((exam) => [
      exam.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/-$/, ""),
      {},
    ])),
  );
});

test("rejects a topic whose exam is absent from the manifest", async (t) => {
  configureBankFunction(t, async (url) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/contents/data/index.json"))
      return githubResponse(content({ "rrb-je": {} }));
    assert.fail(`Unexpected GitHub request: ${url}`);
  });
  const response = await requestBankFunction("", "POST", {
    bank: { ...bank, exam: "rrb-ntpc" },
  });
  assert.equal(response.status, 409);
  assert.match((await response.json()).error, /no longer available/);
});
