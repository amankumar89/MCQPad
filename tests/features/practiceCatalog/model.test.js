import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addSubject,
  addTopic,
  mergeSubjects,
  moveSubject,
  moveTopic,
} from "../../../src/features/practiceCatalog/model.js";

test("merges bank and saved topics by subject and unique topic name", () => {
  assert.deepEqual(mergeSubjects(
    [{ name: "Mathematics", topics: ["Algebra", "Geometry"] }],
    [{ name: " mathematics ", topics: ["algebra", "Number System"] }],
  ), [{
    name: "Mathematics",
    topics: ["Algebra", "Geometry", "Number System"],
  }]);
});

test("rejects duplicate topics per subject and reorders topics", () => {
  const initial = [{ name: "Math", topics: ["Algebra", "Geometry"] }];
  assert.throws(() => addTopic(initial, "Math", " algebra "), /already exists/);
  assert.deepEqual(moveTopic(initial, "Math", 0, 1), [{
    name: "Math",
    topics: ["Geometry", "Algebra"],
  }]);
  assert.deepEqual(moveSubject([...initial, { name: "Science", topics: [] }], 0, 1), [
    { name: "Science", topics: [] },
    ...initial,
  ]);
  assert.deepEqual(addSubject(initial, "Science"), [
    ...initial,
    { name: "Science", topics: [] },
  ]);
});
