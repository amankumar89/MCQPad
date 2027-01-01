const API = "/.netlify/functions/banks";
const STORAGE_UNAVAILABLE =
  "Question Bank storage isn't available right now. Please try again later or contact the site administrator.";

export function userMessage(reason, fallback) {
  if (reason instanceof TypeError)
    return `${fallback} Check your connection and try again.`;
  return reason instanceof Error ? reason.message : fallback;
}

async function readResponse(response) {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(STORAGE_UNAVAILABLE);
  }
  if (!response.ok)
    throw new Error(data.error || "We couldn't complete that request. Please try again.");
  return data;
}

export async function listBanks() {
  return readResponse(await fetch(`${API}?action=list`));
}

export async function loadBank(path) {
  return readResponse(await fetch(`${API}?action=load&path=${encodeURIComponent(path)}`));
}

export async function saveBank(bank) {
  return readResponse(await fetch(API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ bank }),
  }));
}

export async function appendQuestionTopic(bank) {
  return readResponse(await fetch(API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "append-topic", bank }),
  }));
}

export async function previewBank(bank) {
  return readResponse(await fetch(API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "preview", bank }),
  }));
}

export async function removeExam(name) {
  return readResponse(await fetch(
    `${API}?action=exam&name=${encodeURIComponent(name)}`,
    { method: "DELETE" },
  ));
}

export async function restoreExamList() {
  return readResponse(await fetch(`${API}?action=restore-exams`, { method: "POST" }));
}
