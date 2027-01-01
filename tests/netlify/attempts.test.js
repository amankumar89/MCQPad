import { test } from "node:test";
import assert from "node:assert/strict";
import attemptsHandler from "../../netlify/functions/attempts.js";
import { decodeContent, encodeContent } from "../../netlify/functions/lib/githubClient.js";

function githubResponse(payload, status = 200) {
  return new Response(payload === null ? null : JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function configureAttemptFunction(t, fetchMock) {
  const originalFetch = globalThis.fetch;
  const keys = ["GITHUB_TOKEN", "GITHUB_OWNER", "GITHUB_REPO", "GITHUB_BRANCH"];
  const originalEnv = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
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

function requestAttempt(query, method = "GET", body) {
  return attemptsHandler(new Request(
    `https://mcqpad.test/.netlify/functions/attempts${query}`,
    {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
  ));
}

const sheet = {
  config: { count: "2", reward: "1", penalty: "0" },
  page: "key",
  position: 2,
  answers: { 1: "A" },
  flags: {},
  key: "",
};

const bankAttempt = {
  title: "Chemistry",
  language: "English",
  quiz: {
    questions: [{
      id: "q1",
      label: "Q1",
      text: { en: "What is water?", hi: "" },
      options: [
        { key: "A", text: { en: "H2O", hi: "" } },
        { key: "B", text: { en: "CO2", hi: "" } },
      ],
      answer: "A",
      explanation: { en: "Water is H2O.", hi: "" },
    }],
    answers: { 1: "A" },
    flags: {},
  },
};

test("saves attempt snapshots to a unique GitHub file", async (t) => {
  let written;
  configureAttemptFunction(t, async (url, options = {}) => {
    assert.match(new URL(url).pathname, /\/contents\/data\/attempt-history\/\d{4}\/\d{2}\/\d{2}\/[0-9a-f]{2}\/\d+-[0-9a-f-]+\.json$/);
    assert.equal(options.method, "PUT");
    written = JSON.parse(options.body);
    return githubResponse({ content: written.content, sha: "new-sha" }, 201);
  });

  const response = await requestAttempt("", "POST", { sheet });
  const data = await response.json();
  assert.equal(response.status, 201);
  assert.match(data.id, /^\d{13}-[0-9a-f-]{36}$/);
  assert.deepEqual(JSON.parse(decodeContent(written.content)), sheet);
  assert.equal(written.branch, "main");
  assert.equal(written.sha, undefined);
});

test("saves and loads a validated question-bank attempt", async (t) => {
  let written;
  let savedId;
  configureAttemptFunction(t, async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (options.method === "PUT") {
      written = JSON.parse(options.body);
      savedId = decodeURIComponent(path.split("/").at(-1).replace(/\.json$/, ""));
      return githubResponse({ content: written.content, sha: "bank-sha" }, 201);
    }
    if (path.endsWith(`/${savedId}.json`))
      return githubResponse({ content: written.content, sha: "bank-sha" });
    assert.fail(`Unexpected GitHub request: ${url}`);
  });

  const createResponse = await requestAttempt("", "POST", { bankAttempt });
  const created = await createResponse.json();
  assert.equal(createResponse.status, 201);
  assert.deepEqual(JSON.parse(decodeContent(written.content)), {
    ...bankAttempt,
    type: "bank",
  });

  const loadResponse = await requestAttempt(`?action=load&id=${created.id}`);
  const loaded = await loadResponse.json();
  assert.equal(loadResponse.status, 200);
  assert.equal(loaded.id, created.id);
  assert.deepEqual(loaded.bankAttempt, { ...bankAttempt, type: "bank" });
});

test("lists saved attempts and loads a validated snapshot", async (t) => {
  const timestamp = 1766480000000;
  const ids = Array.from({ length: 35 }, (_, index) =>
    `${timestamp + index}-12345678-1234-4234-8234-${String(index).padStart(12, "0")}`,
  );
  const id = ids[0];
  const [year, month, day] = new Date(timestamp).toISOString().slice(0, 10).split("-");
  const shard = id.slice(14).replace(/-/g, "").slice(0, 2);
  configureAttemptFunction(t, async (url) => {
    const path = new URL(url).pathname;
    const root = "/contents/data/attempt-history";
    if (path.endsWith(root))
      return githubResponse([{ name: year, type: "dir" }]);
    if (path.endsWith(`${root}/${year}`))
      return githubResponse([{ name: month, type: "dir" }]);
    if (path.endsWith(`${root}/${year}/${month}`))
      return githubResponse([{ name: day, type: "dir" }]);
    if (path.endsWith(`${root}/${year}/${month}/${day}`))
      return githubResponse([{ name: shard, type: "dir" }]);
    if (path.endsWith(`${root}/${year}/${month}/${day}/${shard}`))
      return githubResponse(ids.map((entry) => ({ name: `${entry}.json`, type: "file" })));
    if (path.endsWith(`${root}/${year}/${month}/${day}/${shard}/${id}.json`))
      return githubResponse({ content: encodeContent(JSON.stringify(sheet)), sha: "saved-sha" });
    assert.fail(`Unexpected GitHub request: ${url}`);
  });

  const listResponse = await requestAttempt("?action=list");
  const listed = (await listResponse.json()).attempts;
  assert.equal(listed.length, 35);
  assert.equal(listed[0].id, ids.at(-1));
  const loadResponse = await requestAttempt(`?action=load&id=${id}`);
  const data = await loadResponse.json();
  assert.equal(loadResponse.status, 200);
  assert.equal(data.id, id);
  assert.deepEqual(data.sheet, sheet);
});

test("updates a saved attempt using the current GitHub content SHA", async (t) => {
  const id = "1766480000000-12345678-1234-4234-8234-123456789abc";
  const [year, month, day] = new Date(Number(id.slice(0, 13))).toISOString().slice(0, 10).split("-");
  const shard = id.slice(14).replace(/-/g, "").slice(0, 2);
  let update;
  configureAttemptFunction(t, async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (options.method === "PUT") {
      update = JSON.parse(options.body);
      return githubResponse({ content: update.content, sha: "updated-sha" });
    }
    if (path.endsWith(`/contents/data/attempt-history/${year}/${month}/${day}/${shard}/${id}.json`))
      return githubResponse({ content: encodeContent(JSON.stringify(sheet)), sha: "current-sha" });
    assert.fail(`Unexpected GitHub request: ${url}`);
  });

  const completed = { ...sheet, page: "results", key: "A B" };
  const response = await requestAttempt(`?id=${id}`, "PUT", { sheet: completed });
  assert.equal(response.status, 200);
  assert.equal(update.sha, "current-sha");
  assert.deepEqual(JSON.parse(decodeContent(update.content)), completed);
});

test("deletes a saved attempt using the current GitHub content SHA", async (t) => {
  const id = "1766480000000-12345678-1234-4234-8234-123456789abc";
  const path = `/contents/data/attempt-history/${new Date(Number(id.slice(0, 13))).toISOString().slice(0, 10).replace(/-/g, "/")}/${id.slice(14).replace(/-/g, "").slice(0, 2)}/${id}.json`;
  let deletion;
  configureAttemptFunction(t, async (url, options = {}) => {
    assert.ok(new URL(url).pathname.endsWith(path));
    if (options.method === "DELETE") {
      deletion = JSON.parse(options.body);
      return githubResponse({ commit: { sha: "delete-commit" } });
    }
    return githubResponse({ content: encodeContent(JSON.stringify(sheet)), sha: "current-sha" });
  });

  const response = await requestAttempt(`?id=${id}`, "DELETE");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { id });
  assert.deepEqual(deletion, {
    message: "Delete practice attempt",
    sha: "current-sha",
    branch: "main",
  });
});

test("clears every listed attempt and reports the number deleted", async (t) => {
  const ids = [
    "1766480000000-12345678-1234-4234-8234-123456789abc",
    "1766480000001-12345678-1234-4234-8234-123456789abd",
  ];
  const [year, month, day] = new Date(Number(ids[0].slice(0, 13))).toISOString().slice(0, 10).split("-");
  const shard = ids[0].slice(14).replace(/-/g, "").slice(0, 2);
  const root = "/contents/data/attempt-history";
  const deleted = [];
  configureAttemptFunction(t, async (url, options = {}) => {
    const path = new URL(url).pathname;
    if (options.method === "DELETE") {
      const body = JSON.parse(options.body);
      assert.equal(body.branch, "main");
      assert.equal(body.sha, `sha-${path.split("/").at(-1).replace(/\.json$/, "").slice(-4)}`);
      deleted.push(path.split("/").at(-1).replace(/\.json$/, ""));
      return githubResponse({ commit: { sha: "delete-commit" } });
    }
    if (path.endsWith(root)) return githubResponse([{ name: year, type: "dir" }]);
    if (path.endsWith(`${root}/${year}`)) return githubResponse([{ name: month, type: "dir" }]);
    if (path.endsWith(`${root}/${year}/${month}`)) return githubResponse([{ name: day, type: "dir" }]);
    if (path.endsWith(`${root}/${year}/${month}/${day}`)) return githubResponse([{ name: shard, type: "dir" }]);
    if (path.endsWith(`${root}/${year}/${month}/${day}/${shard}`))
      return githubResponse(ids.map((id) => ({ name: `${id}.json`, type: "file" })));
    if (ids.some((id) => path.endsWith(`/${id}.json`))) {
      const id = path.split("/").at(-1).replace(/\.json$/, "");
      return githubResponse({ content: encodeContent(JSON.stringify(sheet)), sha: `sha-${id.slice(-4)}` });
    }
    assert.fail(`Unexpected GitHub request: ${url}`);
  });

  const response = await requestAttempt("?action=clear", "DELETE");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { deleted: 2 });
  assert.deepEqual(deleted.sort(), [...ids].sort());
});

test("accepts completed attempts without an answer key", async (t) => {
  let written;
  configureAttemptFunction(t, async (_url, options = {}) => {
    written = JSON.parse(options.body);
    return githubResponse({ content: written.content, sha: "new-sha" }, 201);
  });

  const response = await requestAttempt("", "POST", {
    sheet: { ...sheet, page: "results" },
  });
  assert.equal(response.status, 201);
  const saved = JSON.parse(decodeContent(written.content));
  assert.equal(saved.page, "results");
  assert.equal(saved.key, "");
});

test("rejects invalid attempt data and malformed IDs before GitHub access", async (t) => {
  configureAttemptFunction(t, async () => assert.fail("GitHub should not be called"));
  const invalidAttempt = await requestAttempt("", "POST", { sheet: { page: "invalid" } });
  assert.equal(invalidAttempt.status, 400);
  const invalidBankAttempt = await requestAttempt("", "POST", {
    bankAttempt: { ...bankAttempt, quiz: { ...bankAttempt.quiz, answers: { 2: "A" } } },
  });
  assert.equal(invalidBankAttempt.status, 400);
  const invalidId = await requestAttempt("?action=load&id=../secrets");
  assert.equal(invalidId.status, 400);
  const invalidDeleteId = await requestAttempt("?id=../secrets", "DELETE");
  assert.equal(invalidDeleteId.status, 400);
});
