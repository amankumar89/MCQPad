import { Buffer } from "node:buffer";

const API = "https://api.github.com";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function bankName(value) {
  if (typeof value !== "string") return null;
  const name = value.trim();
  if (
    !name ||
    name.length > 80 ||
    name === "." ||
    name === ".." ||
    !/^[\p{L}\p{N} _.-]+$/u.test(name)
  )
    return null;
  return name;
}

function apiUrl(owner, repo, branch, path) {
  const encodedPath = path.split("/").map(encodeURIComponent).join("/");
  const url = new URL(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`, API);
  url.searchParams.set("ref", branch);
  return url;
}

async function githubRequest(url, token, options = {}) {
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

function githubError(payload, status) {
  const error = new Error("Question bank storage is having trouble right now. Please try again shortly.");
  error.status = status;
  error.cause = payload?.message;
  return error;
}

export default async function handler(request) {
  const { GITHUB_TOKEN: token, GITHUB_OWNER: owner, GITHUB_REPO: repo, GITHUB_BRANCH: branch } = process.env;
  if (!token || !owner || !repo || !branch)
    return json({ error: "Question Bank storage isn't ready yet. Please contact the site administrator." }, 503);

  try {
    if (request.method === "GET") {
      const url = new URL(request.url);
      const action = url.searchParams.get("action");
      if (action === "list") {
        const { response, payload } = await githubRequest(apiUrl(owner, repo, branch, "data"), token);
        if (response.status === 404) return json({ banks: [] });
        if (!response.ok) throw githubError(payload, 502);
        if (!Array.isArray(payload))
          throw Object.assign(new Error("We couldn't read the saved question banks. Please refresh and try again."), { status: 502 });
        const banks = payload
          .filter((file) => file.type === "file" && file.name.endsWith(".json"))
          .map((file) => file.name.slice(0, -5))
          .sort((a, b) => a.localeCompare(b));
        return json({ banks });
      }
      if (action === "load") {
        const name = bankName(url.searchParams.get("name"));
        if (!name)
          return json({ error: "We couldn't find that bank name. Refresh the list and choose a saved bank." }, 400);
        const { response, payload } = await githubRequest(
          apiUrl(owner, repo, branch, `data/${name}.json`),
          token,
        );
        if (response.status === 404)
          return json({ error: "We couldn't find that saved question bank. Refresh the list and try again." }, 404);
        if (!response.ok) throw githubError(payload, 502);
        if (typeof payload?.content !== "string")
          throw Object.assign(new Error("We couldn't open that saved question bank. Please try again."), { status: 502 });
        const content = Buffer.from(payload.content.replace(/\s/g, ""), "base64").toString("utf8");
        try {
          return json({ bank: JSON.parse(content) });
        } catch {
          throw Object.assign(
            new Error("That saved question bank can't be opened because its file is damaged. Please upload it again."),
            { status: 502 },
          );
        }
      }
      return json({ error: "We couldn't complete that request. Please try again." }, 400);
    }

    if (request.method === "POST") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "We couldn't read that upload. Please choose a valid JSON file and try again." }, 400);
      }
      const name = bankName(body?.name);
      if (!name)
        return json({ error: "Enter a bank name with up to 80 letters or numbers. Spaces, dots, underscores, and hyphens are also allowed." }, 400);
      if (!body.content || typeof body.content !== "object")
        return json({ error: "That file doesn't contain a question bank. Please choose a JSON bank and try again." }, 400);

      const path = `data/${name}.json`;
      const fileUrl = apiUrl(owner, repo, branch, path);
      const existing = await githubRequest(fileUrl, token);
      if (existing.response.ok)
        return json({ error: "That name is already in use. Please choose a different bank name." }, 409);
      if (existing.response.status !== 404)
        throw githubError(existing.payload, 502);

      const contents = JSON.stringify(body.content, null, 2);
      const encoded = Buffer.from(new TextEncoder().encode(contents)).toString("base64");
      const { response, payload } = await githubRequest(fileUrl, token, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          message: `Add question bank: ${name}`,
          content: encoded,
          branch,
        }),
      });
      if (!response.ok) {
        if (response.status === 409)
          return json({ error: "That name is already in use. Please choose a different bank name." }, 409);
        if (response.status === 422) {
          const current = await githubRequest(fileUrl, token);
          if (current.response.ok)
            return json({ error: "That name is already in use. Please choose a different bank name." }, 409);
        }
        throw githubError(payload, 502);
      }
      return json({ saved: true, name }, 201);
    }

    return json({ error: "We couldn't complete that request. Please try again." }, 405);
  } catch (error) {
    console.error("Question bank storage request failed:", error);
    const message = error.status
      ? error.message
      : "We couldn't reach Question Bank storage. Please try again later.";
    return json({ error: message }, error.status || 502);
  }
}
