import { randomUUID } from "node:crypto";
import {
  apiUrl,
  decodeContent,
  encodeContent,
  githubRequest,
} from "./githubClient.js";

const DIRECTORY = "data/attempt-history";
const ATTEMPT_ID = /^\d{13}-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const YEAR = /^\d{4}$/;
const MONTH = /^(0[1-9]|1[0-2])$/;
const DAY = /^(0[1-9]|[12]\d|3[01])$/;
const SHARD = /^[0-9a-f]{2}$/;

function failure(message, status = 502) {
  return Object.assign(new Error(message), { status });
}

export function isAttemptId(id) {
  return typeof id === "string" && ATTEMPT_ID.test(id);
}

function attemptPath(id) {
  if (!isAttemptId(id)) throw failure("That saved attempt could not be found.", 404);
  const date = new Date(Number(id.slice(0, 13)));
  if (!Number.isFinite(date.getTime()))
    throw failure("That saved attempt could not be found.", 404);
  const [year, month, day] = date.toISOString().slice(0, 10).split("-");
  const shard = id.slice(14).replace(/-/g, "").slice(0, 2);
  return `${DIRECTORY}/${year}/${month}/${day}/${shard}/${id}.json`;
}

function storageFailure() {
  return failure("Attempt History storage is having trouble right now. Please try again shortly.");
}

async function mapLimit(items, limit, callback) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await callback(items[index]);
    }
  }));
  return results;
}

async function readAttempt(owner, repo, branch, token, id) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, attemptPath(id)),
    token,
  );
  if (response.status === 404)
    throw failure("We couldn't find that saved attempt.", 404);
  if (!response.ok) throw storageFailure();
  if (typeof payload?.content !== "string" || typeof payload?.sha !== "string")
    throw storageFailure();
  let sheet;
  try {
    sheet = JSON.parse(decodeContent(payload.content));
  } catch {
    throw failure("That saved attempt can't be opened because its file is damaged.");
  }
  return { sheet, sha: payload.sha };
}

export async function listAttempts(owner, repo, branch, token) {
  async function listDirectory(path) {
    const { response, payload } = await githubRequest(
      apiUrl(owner, repo, branch, path),
      token,
    );
    if (response.status === 404) return [];
    if (!response.ok || !Array.isArray(payload)) throw storageFailure();
    return payload;
  }

  const years = (await listDirectory(DIRECTORY))
    .filter((entry) => entry.type === "dir" && YEAR.test(entry.name));
  const yearEntries = await mapLimit(years, 3, async ({ name: year }) => {
    const months = (await listDirectory(`${DIRECTORY}/${year}`))
      .filter((entry) => entry.type === "dir" && MONTH.test(entry.name));
    return mapLimit(months, 3, async ({ name: month }) => {
      const monthPath = `${DIRECTORY}/${year}/${month}`;
      const days = (await listDirectory(monthPath))
        .filter((entry) => entry.type === "dir" && DAY.test(entry.name));
      return mapLimit(days, 3, async ({ name: day }) => {
        const dayPath = `${monthPath}/${day}`;
        const shards = (await listDirectory(dayPath))
          .filter((entry) => entry.type === "dir" && SHARD.test(entry.name));
        return mapLimit(shards, 3, async ({ name: shard }) => {
          const files = await listDirectory(`${dayPath}/${shard}`);
          return files
            .filter((file) => typeof file.name === "string" && file.type === "file" &&
              ATTEMPT_ID.test(file.name.replace(/\.json$/i, "")))
            .map((file) => ({ id: file.name.slice(0, -5) }));
        });
      });
    });
  });
  return yearEntries.flat(4).sort((a, b) => b.id.localeCompare(a.id));
}

export async function loadAttempt(owner, repo, branch, token, id) {
  const { sheet } = await readAttempt(owner, repo, branch, token, id);
  return sheet;
}

export async function createAttempt(owner, repo, branch, token, sheet) {
  const id = `${Date.now()}-${randomUUID()}`;
  const url = apiUrl(owner, repo, branch, attemptPath(id));
  const { response } = await githubRequest(url, token, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      message: "Save practice attempt",
      content: encodeContent(JSON.stringify(sheet, null, 2)),
      branch,
    }),
  });
  if (!response.ok) throw storageFailure();
  return id;
}

export async function updateAttempt(owner, repo, branch, token, id, sheet) {
  const url = apiUrl(owner, repo, branch, attemptPath(id));
  const { sha } = await readAttempt(owner, repo, branch, token, id);
  const { response } = await githubRequest(url, token, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      message: "Update practice attempt",
      content: encodeContent(JSON.stringify(sheet, null, 2)),
      sha,
      branch,
    }),
  });
  if (!response.ok) throw storageFailure();
  return id;
}

export async function deleteAttempt(owner, repo, branch, token, id) {
  const url = apiUrl(owner, repo, branch, attemptPath(id));
  const { sha } = await readAttempt(owner, repo, branch, token, id);
  const { response } = await githubRequest(url, token, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      message: "Delete practice attempt",
      sha,
      branch,
    }),
  });
  if (!response.ok) throw storageFailure();
  return id;
}

export async function clearAttempts(owner, repo, branch, token) {
  const attempts = await listAttempts(owner, repo, branch, token);
  const results = await mapLimit(attempts, 3, async ({ id }) => {
    try {
      await deleteAttempt(owner, repo, branch, token, id);
      return null;
    } catch (error) {
      return error;
    }
  });
  const failureResult = results.find(Boolean);
  if (failureResult) throw failureResult;
  return attempts.length;
}
