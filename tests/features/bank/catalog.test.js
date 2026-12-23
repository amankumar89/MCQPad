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

test("the catalog points to standalone topic files matching the RRB schema", () => {
  const manifest = JSON.parse(fs.readFileSync(new URL("index.json", DATA), "utf8"));
  const entries = topicPaths(manifest);
  const indexedFiles = new Set(entries.map(({ file }) => path.resolve(DATA.pathname, file)));
  const nestedFiles = Object.keys(manifest)
    .flatMap((exam) => {
      const directory = path.join(DATA.pathname, exam);
      return fs.existsSync(directory) ? allJsonFiles(directory) : [];
    })
    .map((file) => path.resolve(file));

  assert.ok(entries.length > 0);
  assert.deepEqual(nestedFiles.sort(), [...indexedFiles].sort());
  for (const entry of entries) {
    assert.equal(entry.file, `${entry.exam}/${entry.stage}/${entry.subject}/${entry.topic}.json`);
    const bank = JSON.parse(fs.readFileSync(path.resolve(DATA.pathname, entry.file), "utf8"));
    assert.deepEqual(Object.keys(bank), ["exam", "stage", "subject", "topic", "questions"]);
    assert.equal(bank.exam, entry.exam);
    assert.equal(bank.stage, entry.stage);
    assert.equal(bank.subject.id, entry.subject);
    assert.equal(bank.topic.id, entry.topic);
    assert.ok(bank.questions.length > 0);
    for (const question of bank.questions) {
      assert.deepEqual(Object.keys(question), ["id", "label", "title", "options", "answers", "explanation"]);
      assert.equal(question.answers.length, 1);
      assert.ok(question.options.some(({ key }) => key === question.answers[0]));
      assert.ok(question.options.every((option) =>
        typeof option.en === "string" && typeof option.hi === "string",
      ));
    }
  }
});
