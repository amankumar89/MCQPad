import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyUploadChoice,
  CREATE_NEW_SUBJECT,
} from "../../../src/features/bank/uploadSelection.js";

const uploads = [
  {
    layout: "topics",
    examChoice: "RRB JE",
    stageChoice: "CBT 1",
    subjectChoice: "Mathematics",
    customSubject: "",
    yearChoice: "2024",
  },
  {
    layout: "subjects",
    examChoice: "RRB ALP",
    stageChoice: "CBT 2 – Part A",
    subjectChoice: "",
    customSubject: "",
    yearChoice: "",
  },
];

test("applying an exam to all files clears their dependent stage and subject choices", () => {
  const result = applyUploadChoice(uploads, "examChoice", "RRB NTPC (Graduate)");
  assert.deepEqual(
    result.map(({ examChoice, stageChoice, subjectChoice }) => ({
      examChoice,
      stageChoice,
      subjectChoice,
    })),
    [
      {
        examChoice: "RRB NTPC (Graduate)",
        stageChoice: "",
        subjectChoice: "",
      },
      {
        examChoice: "RRB NTPC (Graduate)",
        stageChoice: "",
        subjectChoice: "",
      },
    ],
  );
  assert.equal(uploads[0].examChoice, "RRB JE");
});

test("applying a subject skips files whose subject list is embedded in the JSON", () => {
  const result = applyUploadChoice(
    uploads,
    "subjectChoice",
    CREATE_NEW_SUBJECT,
    "Electronics Engineering",
  );
  assert.equal(result[0].subjectChoice, CREATE_NEW_SUBJECT);
  assert.equal(result[0].customSubject, "Electronics Engineering");
  assert.equal(result[1], uploads[1]);
});

test("applying stage and year values changes only their expected fields", () => {
  const staged = applyUploadChoice(uploads, "stageChoice", "CBT 2");
  assert.ok(staged.every((upload) => upload.stageChoice === "CBT 2"));
  assert.ok(staged.every((upload) => upload.subjectChoice === ""));

  const yearTagged = applyUploadChoice(uploads, "yearChoice", "2025");
  assert.ok(yearTagged.every((upload) => upload.yearChoice === "2025"));
  assert.equal(yearTagged[0].stageChoice, uploads[0].stageChoice);
});
