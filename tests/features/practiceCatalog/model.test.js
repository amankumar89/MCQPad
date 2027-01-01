import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addSubject,
  addTopic,
  addTopics,
  mergeSubjects,
  moveSubject,
  moveTopic,
  parseMultipleTopicNames,
  removeSubject,
  removeTopic,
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
  assert.deepEqual(addTopic(initial, "Math", "Complex numbers, introduction"), [{
    name: "Math",
    topics: ["Algebra", "Geometry", "Complex numbers, introduction"],
  }]);
  assert.deepEqual(removeTopic(initial, "Math", "Algebra"), [{
    name: "Math",
    topics: ["Geometry"],
  }]);
  assert.deepEqual(removeSubject(initial, "Math"), []);
});

test("parses comma-separated topics and merges unique names into the selected subject", () => {
  const names = parseMultipleTopicNames(" Algebra, Geometry ");
  assert.deepEqual(names, ["Algebra", "Geometry"]);
  const result = addTopics(
    [{ name: "Mathematics", topics: ["Algebra"] }],
    "Mathematics",
    [...names, "geometry", "Number System"],
  );
  assert.deepEqual(result, [{
    name: "Mathematics",
    topics: ["Algebra", "Geometry", "Number System"],
  }]);
  assert.throws(() => parseMultipleTopicNames("Algebra"), /at least two/);
  assert.throws(() => parseMultipleTopicNames("Algebra,,Geometry"), /without empty names/);
});
