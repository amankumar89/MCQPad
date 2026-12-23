import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ELECTRONICS_ALLIED_TOPICS,
  EXAM_FILTERS,
  RRB_EXAMS,
} from "../../../src/data/rrbSyllabus.js";

test("syllabus data includes the RRB exam filters and all requested stages", () => {
  assert.equal(RRB_EXAMS.length, 7);
  assert.equal(EXAM_FILTERS.length, 8);
  assert.deepEqual(
    RRB_EXAMS.map(({ id }) => id),
    [
      "rrb-je",
      "rrb-ntpc-graduate",
      "rrb-ntpc-undergraduate",
      "rrb-alp",
      "rrb-technician",
      "rrb-group-d",
      "rrb-section-controller",
    ],
  );
  for (const exam of RRB_EXAMS) {
    assert.ok(exam.stages.length > 0, `${exam.name} has stages`);
    for (const stage of exam.stages) {
      assert.ok(stage.name);
      assert.ok(stage.details);
      assert.ok(stage.subjects.length > 0);
    }
  }
});

test("question totals and Electronics & Allied topics match the syllabus", () => {
  const findStage = (examId, stageId) =>
    RRB_EXAMS.find(({ id }) => id === examId).stages.find(({ id }) => id === stageId);
  assert.equal(
    findStage("rrb-je", "cbt-1").subjects.reduce((sum, subject) => sum + subject.questions, 0),
    100,
  );
  assert.equal(
    findStage("rrb-je", "cbt-2").subjects.reduce((sum, subject) => sum + subject.questions, 0),
    150,
  );
  assert.equal(
    findStage("rrb-section-controller", "cbt").subjects.reduce((sum, subject) => sum + subject.questions, 0),
    100,
  );
  assert.equal(findStage("rrb-group-d", "pet").negativeMarking, false);
  assert.equal(findStage("rrb-alp", "cbat").negativeMarking, false);
  assert.equal(findStage("rrb-section-controller", "cbat").negativeMarking, false);
  assert.equal(ELECTRONICS_ALLIED_TOPICS.length, 11);
  assert.ok(ELECTRONICS_ALLIED_TOPICS.includes("PCB, Soldering & Workshop Practice"));
});
