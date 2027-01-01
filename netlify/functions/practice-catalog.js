import { SUBJECT_PRESETS } from "../../shared/questionBankConstants.js";
import { listBankSummaries } from "./lib/bankRepository.js";
import {
  apiUrl,
  encodeContent,
  githubError,
  githubRequest,
} from "./lib/githubClient.js";
import {
  bankSubjectsForResponse,
  bankSubjectsFromSummaries,
  mergeBankSubjects,
  readPracticeCatalog,
  readPracticeIndex,
  updatePracticeIndex,
  validateCatalogSubjects,
} from "./lib/practiceIndex.js";

const CATALOG_PATH = "data/practice-topics.json";

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

function failure(message, status = 502) {
  return Object.assign(new Error(message), { status });
}

async function writeCatalog(owner, repo, branch, token, subjects, sha) {
  const { response, payload } = await githubRequest(
    apiUrl(owner, repo, branch, CATALOG_PATH),
    token,
    {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        message: "Update Practice subject topics",
        content: encodeContent(JSON.stringify({ subjects }, null, 2)),
        branch,
        ...(sha ? { sha } : {}),
      }),
    },
  );
  if (!response.ok) {
    const error = githubError(payload, response.status);
    throw error;
  }
  return payload?.content?.sha || null;
}

async function loadPracticeIndex(owner, repo, branch, token) {
  const [catalog, stored] = await Promise.all([
    readPracticeCatalog(owner, repo, branch, token),
    readPracticeIndex(owner, repo, branch, token),
  ]);
  if (
    stored &&
    stored.index.initialized &&
    stored.index.catalogExists === catalog.exists &&
    stored.index.catalogSha === catalog.sha
  ) return stored.index;

  const scannedBankSubjects = stored?.index.initialized
    ? null
    : bankSubjectsFromSummaries(
      await listBankSummaries(owner, repo, branch, token),
    );
  const initialize = async () => ({
    version: 1,
    initialized: true,
    catalogExists: catalog.exists,
    catalogSha: catalog.sha,
    subjects: catalog.subjects,
    bankSubjects: scannedBankSubjects ||
      bankSubjectsFromSummaries(await listBankSummaries(owner, repo, branch, token)),
  });
  return updatePracticeIndex(
    owner,
    repo,
    branch,
    token,
    initialize,
    (index) => {
      index.catalogExists = catalog.exists;
      index.catalogSha = catalog.sha;
      index.subjects = catalog.subjects;
      if (scannedBankSubjects) {
        mergeBankSubjects(index, scannedBankSubjects);
        index.initialized = true;
      }
    },
  );
}

function validateBankSubjectDeletions(subjects, savedBankSubjects) {
  const submittedByName = new Map(subjects.map((subject) => [
    subject.name.toLocaleLowerCase(),
    subject,
  ]));
  for (const bankSubject of savedBankSubjects) {
    const submitted = submittedByName.get(bankSubject.name.toLocaleLowerCase());
    if (!submitted)
      throw failure(`Can't delete ${bankSubject.name} because it has saved questions.`, 409);
    for (const topic of bankSubject.topics) {
      if (!submitted.topics.some((name) =>
        name.toLocaleLowerCase() === topic.toLocaleLowerCase()))
        throw failure(`Can't delete ${topic} from ${bankSubject.name} because it has saved questions.`, 409);
    }
  }
}

export default async function handler(request) {
  const { GITHUB_TOKEN: token, GITHUB_OWNER: owner, GITHUB_REPO: repo, GITHUB_BRANCH: branch } = process.env;
  if (!token || !owner || !repo || !branch)
    return json({ error: "Practice catalog storage isn't ready yet. Please contact the site administrator." }, 503);

  try {
    if (request.method === "GET") {
      const index = await loadPracticeIndex(owner, repo, branch, token);
      return json({
        subjects: index.subjects,
        presets: index.catalogExists ? [] : SUBJECT_PRESETS,
        bankSubjects: bankSubjectsForResponse(index.bankSubjects),
      });
    }
    if (request.method === "PUT") {
      let body;
      try {
        body = await request.json();
      } catch {
        return json({ error: "We couldn't read the Practice catalog update." }, 400);
      }
      const subjects = validateCatalogSubjects(body?.subjects);
      const index = await loadPracticeIndex(owner, repo, branch, token);
      const savedBankSubjects = bankSubjectsForResponse(index.bankSubjects);
      validateBankSubjectDeletions(subjects, savedBankSubjects);
      const catalog = await readPracticeCatalog(owner, repo, branch, token);
      const catalogSha = await writeCatalog(
        owner,
        repo,
        branch,
        token,
        subjects,
        catalog.sha,
      );
      await updatePracticeIndex(
        owner,
        repo,
        branch,
        token,
        async () => ({
          version: 1,
          initialized: true,
          catalogExists: true,
          catalogSha,
          subjects,
          bankSubjects: index.bankSubjects,
        }),
        (nextIndex) => {
          nextIndex.catalogExists = true;
          nextIndex.catalogSha = catalogSha;
          nextIndex.subjects = subjects;
        },
      );
      return json({ saved: true, subjects });
    }
    return json({ error: "We couldn't complete that request. Please try again." }, 405);
  } catch (error) {
    console.error("Practice catalog storage request failed:", error);
    return json({
      error: error.status ? error.message : "We couldn't reach Practice catalog storage. Please try again later.",
    }, error.status || 502);
  }
}
