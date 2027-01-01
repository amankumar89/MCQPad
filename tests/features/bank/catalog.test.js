import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const DATA = new URL("../../../data/", import.meta.url);
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function allJsonFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory()
      ? allJsonFiles(file)
      : entry.name.endsWith(".json")
        ? [file]
        : [];
  });
}

test("exam, stage, subject and bank data use the existing catalogs and folders", () => {
  const examStages = JSON.parse(
    fs.readFileSync(new URL("exam-stages.json", DATA), "utf8"),
  );
  const subjects = JSON.parse(
    fs.readFileSync(new URL("subjects.json", DATA), "utf8"),
  );
  const index = JSON.parse(
    fs.readFileSync(new URL("index.json", DATA), "utf8"),
  );
  const practiceCatalog = JSON.parse(
    fs.readFileSync(new URL("practice-topics.json", DATA), "utf8"),
  );
  const practiceIndex = JSON.parse(
    fs.readFileSync(new URL("practice-index.json", DATA), "utf8"),
  );
  const bankFiles = allJsonFiles(DATA.pathname).filter((file) =>
    path.relative(DATA.pathname, file).split(path.sep).length === 4,
  );

  assert.ok(Object.keys(examStages).length > 0);
  assert.ok(subjects.length > 0);
  assert.equal(practiceIndex.version, 1);
  assert.equal(practiceIndex.initialized, true);
  assert.deepEqual(practiceIndex.subjects, practiceCatalog.subjects);
  const practiceBankSubjects = fs.readdirSync(new URL("question-banks/", DATA))
    .filter((name) => name.endsWith(".json"))
    .map((name) => JSON.parse(fs.readFileSync(
      new URL(`question-banks/${name}`, DATA),
      "utf8",
    )))
    .map((bank) => ({
      name: bank.subject.en,
      topics: bank.topics.map(({ name: topicName }) => topicName.en).sort(),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
  assert.deepEqual(
    practiceIndex.bankSubjects.map(({ name, topics: entries }) => ({
      name,
      topics: entries.map(({ name: topicName }) => topicName).sort(),
    })).sort((a, b) => a.name.localeCompare(b.name)),
    practiceBankSubjects,
  );
  const indexedPaths = [...new Set(
    Object.values(index).flatMap((stages) =>
      Object.values(stages).flatMap((subjectsById) =>
        Object.values(subjectsById).flatMap((topics) =>
          Object.values(topics).map((entry) =>
            typeof entry === "string" ? entry : entry.path,
          ),
        ),
      ),
    ),
  )].sort();
  const bankPaths = bankFiles.map((file) =>
    path.relative(DATA.pathname, file).split(path.sep).join("/"),
  ).sort();
  assert.deepEqual(indexedPaths, bankPaths);

  for (const file of bankFiles) {
    const bank = JSON.parse(fs.readFileSync(file, "utf8"));
    const [exam, stage, subject] = path.relative(DATA.pathname, file).split(path.sep);
    assert.deepEqual(
      Object.keys(bank).filter((key) => key !== "year"),
      bank.topics
        ? ["exam", "stage", "subject", "topics"]
        : ["exam", "stage", "subject", "topic", "questions"],
    );
    if (Object.hasOwn(bank, "year")) assert.ok(Number.isInteger(bank.year));
    assert.equal(bank.exam, exam);
    assert.equal(bank.stage, stage);
    assert.equal(bank.subject.id, subject);

    const topics = Array.isArray(bank.topics)
      ? bank.topics
      : [{ ...bank.topic, questions: bank.questions }];
    for (const topic of topics) {
      assert.match(topic.id, ID);
      assert.ok(topic.name.en.trim());
      assert.ok(topic.questions.length > 0);
      assert.deepEqual(
        index[exam][stage][subject][topic.id],
        {
          path: path.relative(DATA.pathname, file).split(path.sep).join("/"),
          topicName: topic.name || { en: topic.en, hi: topic.hi },
          subjectName: bank.subject,
          ...(Number.isInteger(bank.year) ? { year: bank.year } : {}),
        },
      );
      for (const question of topic.questions) {
        assert.deepEqual(
          Object.keys(question),
          ["id", "label", "title", "options", "answers", "explanation"],
        );
        assert.equal(question.answers.length, 1);
        assert.ok(question.options.some(({ key }) => key === question.answers[0]));
        assert.ok(question.options.every((option) =>
          typeof option.en === "string" && typeof option.hi === "string",
        ));
      }
    }
  }
});
