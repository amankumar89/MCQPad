import { test } from "node:test";
import assert from "node:assert/strict";
import handler from "../../netlify/functions/practice-catalog.js";
import { decodeContent, encodeContent } from "../../netlify/functions/lib/githubClient.js";

function githubResponse(payload, status = 200) {
  return new Response(payload === null ? null : JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function mockGitHub(t, extraFiles = [], requests = []) {
  const files = new Map([
    ["data/index.json", JSON.stringify({})],
    ["data/exam-stages.json", JSON.stringify({})],
    ...extraFiles,
  ]);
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
    const path = decodeURIComponent(new URL(url).pathname.split("/contents/")[1] || "");
    requests.push({ path, method: options.method || "GET" });
    if (options.method === "PUT") {
      files.set(path, decodeContent(JSON.parse(options.body).content));
      return githubResponse({ content: { sha: `updated-${path}` } });
    }
    const content = files.get(path);
    if (content !== undefined)
      return githubResponse({
        content: encodeContent(content),
        encoding: "base64",
        sha: `sha-${path}`,
        size: Buffer.byteLength(content),
      });
    const prefix = path ? `${path.replace(/\/$/, "")}/` : "";
    const children = new Map();
    for (const filePath of files.keys()) {
      if (!filePath.startsWith(prefix)) continue;
      const remainder = filePath.slice(prefix.length);
      const [name, ...rest] = remainder.split("/");
      children.set(name, rest.length ? "dir" : "file");
    }
    return children.size
      ? githubResponse([...children].map(([name, type]) => ({ name, type })))
      : githubResponse(null, 404);
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  return files;
}

function request(method, body) {
  return handler(new Request("https://mcqpad.test/.netlify/functions/practice-catalog", {
    method,
    ...(body === undefined ? {} : {
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  }));
}

test("saves the ordered subject-topic catalog under data and rejects duplicate topics", async (t) => {
  const files = mockGitHub(t);
  const subjects = [{ name: "Mathematics", topics: ["Algebra", "Geometry"] }];
  const saved = await request("PUT", { subjects });
  assert.equal(saved.status, 200);
  assert.deepEqual(JSON.parse(files.get("data/practice-topics.json")), { subjects });
  assert.deepEqual(JSON.parse(files.get("data/practice-index.json")).subjects, subjects);

  const duplicate = await request("PUT", {
    subjects: [{ name: "Mathematics", topics: ["Algebra", " algebra "] }],
  });
  assert.equal(duplicate.status, 400);
});

test("provides preset subjects until a catalog has been saved", async (t) => {
  mockGitHub(t);
  const response = await request("GET");
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.ok(data.presets.includes("Mathematics"));
});

test("serves the cached subject-topic index without scanning bank files", async (t) => {
  const subjects = [{ name: "Mathematics", topics: ["Algebra"] }];
  const requests = [];
  mockGitHub(t, [
    ["data/practice-topics.json", JSON.stringify({ subjects })],
    ["data/practice-index.json", JSON.stringify({
      version: 1,
      initialized: true,
      catalogExists: true,
      catalogSha: "sha-data/practice-topics.json",
      subjects,
      bankSubjects: [{
        name: "Mathematics",
        topics: [{ name: "Geometry", path: "question-banks/mathematics.json" }],
      }],
    })],
  ], requests);

  const response = await request("GET");
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(data.subjects, subjects);
  assert.deepEqual(data.bankSubjects, [{
    name: "Mathematics",
    topics: ["Geometry"],
  }]);
  assert.deepEqual(requests.map(({ path }) => path).sort(), [
    "data/practice-index.json",
    "data/practice-topics.json",
  ]);
});

test("rebuilds an empty subject-topic index from the catalog", async (t) => {
  const subjects = [{ name: "Mathematics", topics: ["Algebra"] }];
  const files = mockGitHub(t, [
    ["data/practice-topics.json", JSON.stringify({ subjects })],
    ["data/practice-index.json", ""],
  ]);

  const response = await request("GET");
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(data.subjects, subjects);
  const rebuilt = JSON.parse(files.get("data/practice-index.json"));
  assert.equal(rebuilt.initialized, true);
  assert.deepEqual(rebuilt.subjects, subjects);
});

test("provides every topic from subject-only uploaded banks to the Practice catalog", async (t) => {
  mockGitHub(t, [
    ["data/practice-index.json", JSON.stringify({
      version: 1,
      initialized: false,
      catalogExists: false,
      catalogSha: null,
      subjects: [],
      bankSubjects: [],
    })],
    ["data/question-banks/mathematics.json", JSON.stringify({
      subject: { id: "mathematics", en: "Mathematics", hi: "" },
      topics: [
        {
          id: "algebra",
          name: { en: "Algebra", hi: "" },
          questions: [{
            id: "q1",
            label: "Q1",
            title: { en: "Question", hi: "" },
            options: [{ key: "A", en: "Yes", hi: "" }, { key: "B", en: "No", hi: "" }],
            answers: ["A"],
            explanation: { en: "", hi: "" },
          }],
        },
        {
          id: "geometry",
          name: { en: "Geometry", hi: "" },
          questions: [{
            id: "q2",
            label: "Q1",
            title: { en: "Question", hi: "" },
            options: [{ key: "A", en: "Yes", hi: "" }, { key: "B", en: "No", hi: "" }],
            answers: ["A"],
            explanation: { en: "", hi: "" },
          }],
        },
      ],
    })],
  ]);
  const response = await request("GET");
  const data = await response.json();

  assert.equal(response.status, 200);
  assert.deepEqual(data.bankSubjects, [{
    name: "Mathematics",
    topics: ["Algebra", "Geometry"],
  }]);
});

test("keeps an empty-question subject deleted after the catalog is reloaded", async (t) => {
  const files = mockGitHub(t, [
    ["data/practice-topics.json", JSON.stringify({
      subjects: [{ name: "Mathematics", topics: ["Old topic"] }],
    })],
  ]);
  const removed = await request("PUT", { subjects: [] });
  assert.equal(removed.status, 200);
  assert.deepEqual(JSON.parse(files.get("data/practice-topics.json")), { subjects: [] });

  const reloaded = await request("GET");
  const data = await reloaded.json();
  assert.deepEqual(data.subjects, []);
  assert.deepEqual(data.presets, []);
});

test("rejects deletion of subjects and topics with saved bank questions", async (t) => {
  const bankIndex = {
    "rrb-je": {
      "cbt-1": {
        mathematics: {
          algebra: {
            path: "rrb-je/cbt-1/mathematics/algebra.json",
            topicName: { en: "Algebra", hi: "" },
            subjectName: { en: "Mathematics", hi: "" },
          },
        },
      },
    },
  };
  mockGitHub(t, [
    ["data/index.json", JSON.stringify(bankIndex)],
    ["data/practice-topics.json", JSON.stringify({
      subjects: [{ name: "Mathematics", topics: ["Algebra", "Geometry"] }],
    })],
    ["data/rrb-je/cbt-1/mathematics/algebra.json", "{}"],
  ]);
  const deleteTopic = await request("PUT", {
    subjects: [{ name: "Mathematics", topics: ["Geometry"] }],
  });
  assert.equal(deleteTopic.status, 409);

  const deleteSubject = await request("PUT", { subjects: [] });
  assert.equal(deleteSubject.status, 409);
});
