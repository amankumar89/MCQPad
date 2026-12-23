import { Buffer } from "node:buffer";

const API = "https://api.github.com";

export function apiUrl(owner, repo, branch, path) {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const url = new URL(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`, API);
  url.searchParams.set("ref", branch);
  return url;
}

export async function githubRequest(url, token, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${token}`,
      "x-github-api-version": "2022-11-28",
      ...options.headers,
    },
  });
  const raw = await response.text();
  let payload;
  try {
    payload = raw ? JSON.parse(raw) : null;
  } catch {
    payload = null;
  }
  return { response, payload };
}

export function githubError(payload, status) {
  const error = new Error("Question bank storage is having trouble right now. Please try again shortly.");
  error.status = status;
  error.cause = payload?.message;
  return error;
}

export function decodeContent(content) {
  return Buffer.from(content.replace(/\s/g, ""), "base64").toString("utf8");
}

export function encodeContent(contents) {
  return Buffer.from(new TextEncoder().encode(contents)).toString("base64");
}
