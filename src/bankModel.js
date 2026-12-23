import { OPTIONS, scoreSession } from "./model.js";

export const EXAM_PRESETS = [
  "RRB-JE",
  "RRB-NTPC",
  "RRB-ALP",
  "RRB-Technician",
  "RRB-Section-Controller",
  "RRB Group D",
];
export const STAGE_PRESETS = ["CBT-1", "CBT-2", "Both CBT-1 and CBT-2"];
export const SUBJECT_PRESETS = [
  "Mathematics",
  "Reasoning",
  "Science",
  "Physics",
  "Science Physics",
  "Chemistry",
  "Biology",
  "Static GK",
  "Current Affairs",
  "Computer",
  "Environment",
];
export const MIXED_TOPIC = "Mixed Questions";

function validationError(path, message) {
  const parts = [];
  const subject = path.match(/subjects\[(\d+)\]/);
  const topic = path.match(/topics\[(\d+)\]/);
  const question = path.match(/questions\[(\d+)\]/);
  if (subject) parts.push(`Subject ${Number(subject[1]) + 1}`);
  if (topic) parts.push(`Topic ${Number(topic[1]) + 1}`);
  if (question) parts.push(`Question ${Number(question[1]) + 1}`);
  const option = path.match(/\.options\.([^.]+)$/);
  const field = option?.[1] ? `option ${option[1]}` : ({
    name: "name",
    question: "question text",
    text: "text",
    prompt: "question text",
    options: "options",
    answer: "correct answer",
    correctAnswer: "correct answer",
    explanation: "explanation",
    id: "ID",
  })[path.split(".").at(-1)];
  if (field) parts.push(field);
  return new Error(`${parts.join(", ") || "Question bank"}: ${message}`);
}

function localized(value, path, required = false) {
  let text;
  if (typeof value === "string") text = { en: value, hi: "" };
  else if (value && typeof value === "object" && !Array.isArray(value)) {
    text = {
      en: typeof value.en === "string" ? value.en : "",
      hi: typeof value.hi === "string" ? value.hi : "",
    };
  } else if (value == null && !required) text = { en: "", hi: "" };
  else throw validationError(path, "use plain text or provide English and Hindi versions.");

  if (required && !text.en.trim() && !text.hi.trim())
    throw validationError(path, "add this text.");
  return text;
}

function namedId(value, generated, path) {
  if (value == null || value === "") return generated;
  if (typeof value !== "string" || !value.trim())
    throw validationError(path, "enter a non-empty ID.");
  return value.trim();
}

function assertUnique(items, path) {
  const seen = new Set();
  for (const item of items) {
    if (seen.has(item.id)) throw validationError(path, "remove duplicate IDs.");
    seen.add(item.id);
  }
}

function normalizeOptions(value, path) {
  const entries = Array.isArray(value)
    ? value.map((option, index) => [OPTIONS[index], option])
    : value && typeof value === "object"
      ? Object.entries(value)
      : [];

  if (entries.length < 2 || entries.length > OPTIONS.length)
    throw validationError(path, "add at least two options (up to four).");

  const options = entries.map(([candidate, rawOption], index) => {
    const key = OPTIONS.includes(String(candidate).toUpperCase())
      ? String(candidate).toUpperCase()
      : OPTIONS[index];
    const optionText =
      rawOption && typeof rawOption === "object" && !Array.isArray(rawOption) &&
      ("en" in rawOption || "hi" in rawOption)
        ? rawOption
        : rawOption?.text ?? rawOption;
    return {
      key,
      text: localized(optionText, `${path}.${key}`, true),
    };
  });

  const keys = new Set(options.map((option) => option.key));
  if (keys.size !== options.length)
    throw validationError(path, "use a different letter for each option.");
  return options;
}

export function normalizeBank(input, selectedCategory) {
  const categoryInput = selectedCategory ?? input?.category;
  const category = categoryInput && typeof categoryInput === "object"
    ? Object.fromEntries(
      ["exam", "stage", "subject", "topic"]
        .filter((key) => typeof categoryInput[key] === "string" && categoryInput[key].trim())
        .map((key) => [key, categoryInput[key].trim()]),
    )
    : null;
  const hasQuestionList = Array.isArray(input?.questions);
  if (hasQuestionList && (!category?.exam || !category.stage || !category.subject))
    throw new Error("Choose an exam, test, and subject before adding these questions.");
  const rawSubjects = hasQuestionList
    ? [{
      name: category.subject,
      topics: [{
        name: category.topic || MIXED_TOPIC,
        questions: input.questions,
      }],
    }]
    : Array.isArray(input) ? input : input?.subjects;
  if (!Array.isArray(rawSubjects) || rawSubjects.length === 0)
    throw new Error("Add at least one subject to this question bank.");

  let questionNumber = 0;
  const subjects = rawSubjects.map((subject, subjectIndex) => {
    const subjectPath = `subjects[${subjectIndex}]`;
    if (!subject || typeof subject !== "object" || Array.isArray(subject))
      throw validationError(subjectPath, "add a subject with a name and topics.");
    const rawTopics = subject.topics;
    if (!Array.isArray(rawTopics) || rawTopics.length === 0)
      throw validationError(`${subjectPath}.topics`, "add at least one topic.");
    const subjectName = subject.name ?? subject.subject;
    const topics = rawTopics.map((topic, topicIndex) => {
      const topicPath = `${subjectPath}.topics[${topicIndex}]`;
      if (!topic || typeof topic !== "object" || Array.isArray(topic))
        throw validationError(topicPath, "add a topic with a name and questions.");
      if (!Array.isArray(topic.questions) || topic.questions.length === 0)
        throw validationError(`${topicPath}.questions`, "add at least one question.");
      const topicName = topic.name ?? topic.topic;
      const questions = topic.questions.map((question, questionIndex) => {
        const questionPath = `${topicPath}.questions[${questionIndex}]`;
        if (!question || typeof question !== "object" || Array.isArray(question))
          throw validationError(questionPath, "add a question with text, options, and a correct answer.");
        questionNumber++;
        const options = normalizeOptions(question.options, `${questionPath}.options`);
        const answerValue = question.answer ?? question.correctAnswer;
        const answer = typeof answerValue === "string"
          ? answerValue.trim().toUpperCase()
          : answerValue && typeof answerValue === "object"
            ? String(answerValue.en ?? answerValue.hi ?? "").trim().toUpperCase()
            : "";
        if (!answer) throw validationError(`${questionPath}.answer`, "add the correct option letter.");
        if (!options.some((option) => option.key === answer))
          throw validationError(`${questionPath}.answer`, "choose one of the option letters shown.");
        const explanation = localized(question.explanation, `${questionPath}.explanation`);
        return {
          id: namedId(question.id, `question-${questionNumber}`, `${questionPath}.id`),
          label: typeof question.label === "string" && question.label.trim()
            ? question.label.trim()
            : `Q${questionNumber}`,
          text: localized(
            question.question ?? question.text ?? question.prompt,
            `${questionPath}.question`,
            true,
          ),
          options,
          answer,
          ...(explanation.en.trim() || explanation.hi.trim() ? { explanation } : {}),
        };
      });
      assertUnique(questions, `${topicPath}.questions`);
      return {
        id: namedId(topic.id, `topic-${subjectIndex + 1}-${topicIndex + 1}`, `${topicPath}.id`),
        name: localized(topicName, `${topicPath}.name`, true),
        questions,
      };
    });
    assertUnique(topics, `${subjectPath}.topics`);
    return {
      id: namedId(subject.id, `subject-${subjectIndex + 1}`, `${subjectPath}.id`),
      name: localized(subjectName, `${subjectPath}.name`, true),
      topics,
    };
  });
  assertUnique(subjects, "subjects");
  return {
    ...(category && Object.keys(category).length ? { category } : {}),
    subjects,
  };
}

export function localizedText(value, language) {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return "";
  const en = value?.en || value?.hi || "";
  const hi = value?.hi || value?.en || "";
  if (language === "Both") return en === hi ? en : `${en}\n${hi}`;
  return language === "Hindi" ? hi : en;
}

export function orderQuestions(questions, order, random = Math.random) {
  const ordered = [...questions];
  if (order === "Sequential") return ordered;
  if (order !== "Random") throw new Error(`Unsupported question order: ${order}`);
  for (let index = ordered.length - 1; index > 0; index--) {
    const value = random();
    if (!(value >= 0 && value < 1))
      throw new RangeError("The random source must return a value from 0 up to (but not including) 1.");
    const swapIndex = Math.floor(value * (index + 1));
    [ordered[index], ordered[swapIndex]] = [ordered[swapIndex], ordered[index]];
  }
  return ordered;
}

export function summarizeAttempt(questions, answers, flags) {
  if (!questions.length) throw new Error("Select at least one question to start.");
  const key = questions.map((question) => question.answer);
  const sheet = {
    config: { count: String(questions.length), reward: "1", penalty: "0" },
    answers,
    flags,
  };
  const result = scoreSession(sheet, key);
  const rows = result.rows.map((row, index) => ({
    ...row,
    question: questions[index],
  }));
  return {
    ...result,
    rows,
    unattempted: result.skipped,
    markedForReview: rows.filter((row) => row.flagged).length,
  };
}

