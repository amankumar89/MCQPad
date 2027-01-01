function normalizedName(value) {
  return typeof value === "string" ? value.trim() : "";
}

function nameKey(value) {
  return normalizedName(value).toLocaleLowerCase();
}

function displayName(value) {
  if (typeof value === "string") return normalizedName(value);
  if (value && typeof value === "object" && !Array.isArray(value))
    return normalizedName(value.en || value.name);
  return "";
}

export function mergeSubjects(...collections) {
  const subjects = [];
  const byName = new Map();
  for (const collection of collections) {
    if (!Array.isArray(collection)) continue;
    for (const entry of collection) {
      const name = displayName(entry?.name);
      if (!name) continue;
      const key = nameKey(name);
      let subject = byName.get(key);
      if (!subject) {
        subject = { name, topics: [] };
        byName.set(key, subject);
        subjects.push(subject);
      }
      const topicNames = new Set(subject.topics.map(nameKey));
      const topics = Array.isArray(entry.topics) ? entry.topics : [];
      for (const topic of topics) {
        const topicName = displayName(topic?.name ?? topic);
        const topicKey = nameKey(topicName);
        if (topicKey && !topicNames.has(topicKey)) {
          topicNames.add(topicKey);
          subject.topics.push(topicName);
        }
      }
    }
  }
  return subjects;
}

export function addSubject(subjects, name) {
  const next = normalizedName(name);
  if (!next) throw new Error("Enter a subject name.");
  if (subjects.some((subject) => nameKey(subject.name) === nameKey(next)))
    throw new Error("That subject already exists.");
  return [...subjects, { name: next, topics: [] }];
}

export function addTopic(subjects, subjectName, topicName) {
  const topic = normalizedName(topicName);
  if (!topic) throw new Error("Enter a topic name.");
  const subject = subjects.find((item) => nameKey(item.name) === nameKey(subjectName));
  if (!subject) throw new Error("Choose an existing subject.");
  if (subject.topics.some((existing) => nameKey(existing) === nameKey(topic)))
    throw new Error("That topic already exists in this subject.");
  return subjects.map((item) => item === subject
    ? { ...item, topics: [...item.topics, topic] }
    : item);
}

export function parseMultipleTopicNames(value) {
  if (typeof value !== "string" || !value.trim())
    throw new Error("Enter topic names separated by commas.");
  const topics = value.split(",").map((topic) => topic.trim());
  if (topics.length < 2 || topics.some((topic) => !topic))
    throw new Error("Use at least two topic names separated by commas, without empty names.");
  return topics;
}

export function addTopics(subjects, subjectName, topicNames) {
  if (!Array.isArray(topicNames) || !topicNames.length)
    throw new Error("Choose at least one topic to add.");
  const subject = subjects.find((item) => nameKey(item.name) === nameKey(subjectName));
  if (!subject) throw new Error("Choose an existing subject.");
  const topics = [...subject.topics];
  const topicKeys = new Set(topics.map(nameKey));
  for (const value of topicNames) {
    const topic = normalizedName(value);
    if (!topic) throw new Error("Every topic needs a name.");
    const key = nameKey(topic);
    if (!topicKeys.has(key)) {
      topicKeys.add(key);
      topics.push(topic);
    }
  }
  return subjects.map((item) => item === subject ? { ...item, topics } : item);
}

export function removeSubject(subjects, subjectName) {
  const key = nameKey(subjectName);
  return subjects.filter((subject) => nameKey(subject.name) !== key);
}

export function removeTopic(subjects, subjectName, topicName) {
  const subjectKey = nameKey(subjectName);
  const topicKey = nameKey(topicName);
  return subjects.map((subject) => nameKey(subject.name) === subjectKey
    ? { ...subject, topics: subject.topics.filter((topic) => nameKey(topic) !== topicKey) }
    : subject);
}

export function moveTopic(subjects, subjectName, index, offset) {
  const subject = subjects.find((item) => nameKey(item.name) === nameKey(subjectName));
  const destination = index + offset;
  if (!subject || index < 0 || destination < 0 || destination >= subject.topics.length)
    return subjects;
  return subjects.map((item) => {
    if (item !== subject) return item;
    const topics = [...item.topics];
    [topics[index], topics[destination]] = [topics[destination], topics[index]];
    return { ...item, topics };
  });
}

export function moveSubject(subjects, index, offset) {
  const destination = index + offset;
  if (index < 0 || destination < 0 || destination >= subjects.length)
    return subjects;
  const next = [...subjects];
  [next[index], next[destination]] = [next[destination], next[index]];
  return next;
}
