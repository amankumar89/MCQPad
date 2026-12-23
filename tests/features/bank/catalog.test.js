import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const DATA = new URL("../../../data/", import.meta.url);

function topicPaths(manifest) {
  return Object.entries(manifest).flatMap(([exam, stages]) =>
    Object.entries(stages).flatMap(([stage, subjects]) =>
      Object.entries(subjects).flatMap(([subject, topics]) =>
        Object.entries(topics).map(([topic, file]) => ({
          exam,
          stage,
          subject,
          topic,
          file,
        })),
      ),
    ),
  );
}

function allJsonFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? allJsonFiles(file) : entry.name.endsWith(".json") ? [file] : [];
  });
}

test("the catalog maps subject topic IDs to grouped subject files", () => {
  const manifest = JSON.parse(fs.readFileSync(new URL("index.json", DATA), "utf8"));
  const entries = topicPaths(manifest);
  const filesByPath = new Map();
  for (const entry of entries) {
    const topics = filesByPath.get(entry.file) || [];
    topics.push(entry.topic);
    filesByPath.set(entry.file, topics);
  }
  const indexedFiles = new Set([...filesByPath.keys()].map((file) =>
    path.resolve(DATA.pathname, file),
  ));
  const nestedFiles = Object.keys(manifest)
    .flatMap((exam) => {
      const directory = path.join(DATA.pathname, exam);
      return fs.existsSync(directory) ? allJsonFiles(directory) : [];
    })
    .map((file) => path.resolve(file));

  assert.ok(entries.length > 0);
  assert.deepEqual(nestedFiles.sort(), [...indexedFiles].sort());
  for (const [file, topicIds] of filesByPath) {
    const bank = JSON.parse(fs.readFileSync(path.resolve(DATA.pathname, file), "utf8"));
    const [exam, stage, subject] = file.split("/");
    assert.deepEqual(Object.keys(bank), ["exam", "stage", "subject", "topics"]);
    assert.equal(bank.exam, exam);
    assert.equal(bank.stage, stage);
    assert.equal(bank.subject.id, subject);
    assert.deepEqual(bank.topics.map((topic) => topic.id).sort(), topicIds.sort());
    for (const topic of bank.topics) {
      assert.ok(topic.questions.length > 0);
      for (const question of topic.questions) {
        assert.deepEqual(Object.keys(question), ["id", "label", "title", "options", "answers", "explanation"]);
        assert.equal(question.answers.length, 1);
        assert.ok(question.options.some(({ key }) => key === question.answers[0]));
        assert.ok(question.options.every((option) =>
          typeof option.en === "string" && typeof option.hi === "string",
        ));
      }
    }
  }
});
