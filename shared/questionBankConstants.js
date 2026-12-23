import subjects from "../data/subjects.json" with { type: "json" };
import examStages from "../data/exam-stages.json" with { type: "json" };

export const OPTIONS = ["A", "B", "C", "D"];

export const EXAM_STAGE_PRESETS = examStages;
export const EXAM_PRESETS = Object.keys(EXAM_STAGE_PRESETS);
export const STAGE_PRESETS = [
  ...new Set(Object.values(EXAM_STAGE_PRESETS).flat()),
];
export const SUBJECT_PRESETS = subjects;
export const MIXED_TOPIC = "Mixed Questions";
