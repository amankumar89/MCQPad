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

function mockGitHub(t) {
  const files = new Map([
    ["data/index.json", JSON.stringify({})],
    ["data/exam-stages.json", JSON.stringify({})],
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
    if (options.method === "PUT") {
      files.set(path, decodeContent(JSON.parse(options.body).content));
      return githubResponse({ content: { sha: `updated-${path}` } });
    }
    if (!files.has(path)) return githubResponse(null, 404);
    const content = files.get(path);
    return githubResponse({
      content: encodeContent(content),
      encoding: "base64",
      sha: `sha-${path}`,
      size: Buffer.byteLength(content),
    });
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

  const duplicate = await request("PUT", {
    subjects: [{ name: "Mathematics", topics: ["Algebra", " algebra "] }],
  });
  assert.equal(duplicate.status, 400);
});
