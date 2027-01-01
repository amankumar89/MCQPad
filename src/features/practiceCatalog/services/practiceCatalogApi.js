const API = "/.netlify/functions/practice-catalog";

async function readResponse(response) {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error("Practice catalog storage returned an unreadable response.");
  }
  if (!response.ok)
    throw new Error(data.error || "We couldn't save the Practice catalog.");
  return data;
}

export async function loadPracticeCatalog() {
  return readResponse(await fetch(API));
}

export async function savePracticeCatalog(subjects) {
  return readResponse(await fetch(API, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ subjects }),
  }));
}
