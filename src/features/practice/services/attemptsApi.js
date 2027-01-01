const API = "/.netlify/functions/attempts";
const STORAGE_UNAVAILABLE =
  "Attempt History storage isn't available right now. Please try again later.";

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

export async function listAttempts() {
  return readResponse(await fetch(`${API}?action=list`));
}

export async function loadAttempt(id) {
  return readResponse(await fetch(`${API}?action=load&id=${encodeURIComponent(id)}`));
}

export async function createAttempt(sheet) {
  return readResponse(await fetch(API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sheet }),
  }));
}

export async function createBankAttempt(bankAttempt) {
  return readResponse(await fetch(API, {
    method: "POST",
    headers: {"content-type": "application/json"},
    body: JSON.stringify({bankAttempt}),
  }));
}

export async function updateAttempt(id, sheet) {
  return readResponse(await fetch(`${API}?id=${encodeURIComponent(id)}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sheet }),
  }));
}

export async function deleteAttempt(id) {
  return readResponse(await fetch(`${API}?id=${encodeURIComponent(id)}`, {
    method: "DELETE",
  }));
}

export async function clearAttempts() {
  return readResponse(await fetch(`${API}?action=clear`, {
    method: "DELETE",
  }));
}

export function attemptError(reason, fallback) {
  if (reason instanceof TypeError)
    return `${fallback} Check your connection and try again.`;
  return reason instanceof Error ? reason.message : fallback;
}
