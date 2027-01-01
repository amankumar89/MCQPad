import { scoreSession } from "../../shared/scoring.js";
import {
  EXAM_PRESETS,
  EXAM_STAGE_PRESETS,
  MIXED_TOPIC,
  OPTIONS,
  STAGE_PRESETS,
  SUBJECT_PRESETS,
} from "../../../shared/questionBankConstants.js";

export {
  EXAM_PRESETS,
  EXAM_STAGE_PRESETS,
  MIXED_TOPIC,
  STAGE_PRESETS,
  SUBJECT_PRESETS,
};

export function topicBankId(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function topicBankPath(bank) {
  const parts = [
    bank?.exam,
    bank?.stage,
    bank?.subject?.id,
    bank?.topic?.id,
  ];
  if (parts.some((part) => typeof part !== "string" || !part.trim()))
    throw new Error("A topic bank needs exam, stage, subject, and topic IDs.");
  const ids = parts.map(topicBankId);
  if (ids.some((id) => !id))
    throw new Error("Use IDs containing letters or numbers for each topic bank section.");
  return `${ids.join("/")}.json`;
}

export function serializeTopicBank(exam, stage, subject, topic) {
  const toLocalized = (value) => ({
    en: value?.en || "",
    hi: value?.hi || "",
  });
  return {
    exam: topicBankId(exam),
    stage: topicBankId(stage),
    subject: {
      id: topicBankId(subject.name.en),
      ...toLocalized(subject.name),
    },
    topic: {
      id: topicBankId(topic.name.en),
      ...toLocalized(topic.name),
    },
    questions: topic.questions.map((question) => ({
      id: question.id,
      label: question.label,
      title: toLocalized(question.text),
      options: question.options.map((option) => ({
        key: option.key,
        ...toLocalized(option.text),
      })),
      answers: [question.answer],
      explanation: toLocalized(question.explanation),
    })),
  };
}

export function serializeSubjectBank(exam, stage, subject) {
  const toLocalized = (value) => ({
    en: value?.en || "",
    hi: value?.hi || "",
  });
  const usedTopicIds = new Set();
  return {
    exam: topicBankId(exam),
    stage: topicBankId(stage),
    subject: {
      id: topicBankId(subject.name.en),
      ...toLocalized(subject.name),
    },
    topics: subject.topics.map((topic, index) => {
      const baseId =
        topicBankId(topic.name.en) ||
        topicBankId(topic.id) ||
        `topic-${index + 1}`;
      let id = baseId;
      let suffix = 2;
      while (!id || usedTopicIds.has(id)) id = `${baseId}-${suffix++}`;
      usedTopicIds.add(id);
      return {
        id,
        name: toLocalized(topic.name),
        questions: topic.questions.map((question) => ({
          id: question.id,
          label: question.label,
          title: toLocalized(question.text),
          options: question.options.map((option) => ({
            key: option.key,
            ...toLocalized(option.text),
          })),
          answers: [question.answer],
          explanation: toLocalized(question.explanation),
        })),
      };
    }),
  };
}

export function serializeQuestionTopic(subjectName, topicName, questions) {
  const toLocalized = (value) => ({
    en: value?.en || "",
    hi: value?.hi || "",
  });
  const generatedId = (value, prefix) => {
    const slug = topicBankId(value);
    if (slug) return slug;
    let hash = 2166136261;
    for (const character of String(value)) {
      hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
    }
    return `${prefix}-${(hash >>> 0).toString(36)}`;
  };
  return {
    subject: {
      id: generatedId(subjectName, "subject"),
      en: subjectName,
      hi: "",
    },
    topic: {
      id: generatedId(topicName, "topic"),
      name: { en: topicName, hi: "" },
    },
    questions: questions.map((question) => ({
      id: question.id,
      label: question.label,
      title: toLocalized(question.text),
      options: question.options.map((option) => ({
        key: option.key,
        ...toLocalized(option.text),
      })),
      answers: [question.answer],
      explanation: toLocalized(question.explanation),
    })),
  };
}

export function parseQuestionOnlyJson(value) {
  const parsed = JSON.parse(value);
  if (
    !parsed ||
    typeof parsed !== "object" ||
    Array.isArray(parsed) ||
    !Array.isArray(parsed.questions) ||
    !parsed.questions.length
  ) throw new Error("Provide a JSON object with a non-empty questions array.");
  return parsed.questions;
}

export function omitWithdrawnQuestions(input) {
  let omitted = 0;
  const visit = (value) => {
    if (Array.isArray(value)) {
      value.forEach(visit);
      return;
    }
    if (!value || typeof value !== "object") return;
    for (const [key, child] of Object.entries(value)) {
      if (key !== "questions" || !Array.isArray(child)) {
        visit(child);
        continue;
      }
      value.questions = child.filter((question) => {
        const answer = question?.answer ?? question?.correctAnswer;
        const hasAnswer = typeof answer === "string"
          ? !!answer.trim()
          : answer != null;
        const explanation = typeof question?.explanation === "string"
          ? question.explanation
          : Object.values(question?.explanation || {})
            .filter((text) => typeof text === "string")
            .join(" ");
        if (
          !hasAnswer &&
          /dropped by rrb|आरआरबी ने यह प्रश्न रद्द किया था/i.test(explanation)
        ) {
          omitted++;
          return false;
        }
        return true;
      });
      visit(value.questions);
    }
  };
  visit(input);
  return omitted;
}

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
    ? value.map((option, index) => [option?.key ?? OPTIONS[index], option])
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
  if (
    input && typeof input === "object" && !Array.isArray(input) &&
    input.subject && typeof input.subject === "object" &&
    !input.exam && !input.stage && Array.isArray(input.topics)
  ) {
    return normalizeBank({
      subjects: [{
        id: input.subject.id,
        name: input.subject,
        topics: input.topics.map((topic) => ({
          ...topic,
          questions: topic?.questions?.map((question) => ({
            ...question,
            question: question.title,
            answer: Array.isArray(question.answers) && question.answers.length === 1
              ? question.answers[0]
              : undefined,
          })),
        })),
      }],
    });
  }
  if (
    input && typeof input === "object" && !Array.isArray(input) &&
    typeof input.exam === "string" && typeof input.stage === "string" &&
    input.subject && typeof input.subject === "object" &&
    Array.isArray(input.topics)
  ) {
    const subjects = [{
      id: input.subject.id,
      name: input.subject,
      topics: input.topics.map((topic) => ({
        ...topic,
        questions: topic?.questions?.map((question) => ({
          ...question,
          question: question.title,
          answer: Array.isArray(question.answers) && question.answers.length === 1
            ? question.answers[0]
            : undefined,
        })),
      })),
    }];
    return normalizeBank({
      category: {
        exam: EXAM_PRESETS.find((value) => topicBankId(value) === input.exam) || input.exam,
        stage: STAGE_PRESETS.find((value) => topicBankId(value) === input.stage) || input.stage,
        subject: input.subject.en,
      },
      subjects,
    });
  }
  if (
    input && typeof input === "object" && !Array.isArray(input) &&
    typeof input.exam === "string" && typeof input.stage === "string" &&
    input.subject && typeof input.subject === "object" &&
    input.topic && typeof input.topic === "object" &&
    Array.isArray(input.questions)
  ) {
    const questions = input.questions.map((question, index) => {
      if (!Array.isArray(question?.answers) || question.answers.length !== 1)
        throw validationError(`questions[${index}].answers`, "provide exactly one correct option letter.");
      return {
        ...question,
        question: question.title,
        options: Array.isArray(question.options)
          ? question.options.map((option) => ({
            key: option?.key,
            text: { en: option?.en, hi: option?.hi },
          }))
          : question.options,
        answer: question.answers[0],
      };
    });
    return normalizeBank({
      category: {
        exam: EXAM_PRESETS.find((value) => topicBankId(value) === input.exam) || input.exam,
        stage: STAGE_PRESETS.find((value) => topicBankId(value) === input.stage) || input.stage,
        subject: input.subject.en,
        topic: input.topic.en,
      },
      subjects: [{
        id: input.subject.id,
        name: input.subject,
        topics: [{
          id: input.topic.id,
          name: input.topic,
          questions,
        }],
      }],
    });
  }

  const categoryInput = selectedCategory ?? input?.category;
  const category = categoryInput && typeof categoryInput === "object"
    ? Object.fromEntries(
      ["exam", "stage", "subject", "topic"]
        .filter((key) => typeof categoryInput[key] === "string" && categoryInput[key].trim())
        .map((key) => [key, categoryInput[key].trim()]),
    )
    : null;
  const hasQuestionList = Array.isArray(input?.questions);
  const hasTopicList = Array.isArray(input?.topics);
  if (hasQuestionList && hasTopicList)
    throw new Error("Provide either a questions list or a topics list, not both.");
  if (
    (hasQuestionList || hasTopicList) &&
    (!category?.exam || !category.stage || !category.subject)
  )
    throw new Error("Choose an exam, test, and subject before adding this bank.");
  const rawSubjects = hasQuestionList
    ? [{
      name: category.subject,
      topics: [{
        name: category.topic || MIXED_TOPIC,
        questions: input.questions,
      }],
    }]
    : hasTopicList
      ? [{ name: category.subject, topics: input.topics }]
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

export function findMatchingBankSummaries(banks, selection) {
  if (!Array.isArray(banks) || !selection?.subjectName) return [];
  const nameKey = (value) => typeof value === "string"
    ? value.trim().toLocaleLowerCase()
    : "";
  const subjectKey = nameKey(selection.subjectName);
  const subjectBanks = banks.filter((bank) =>
    nameKey(bank?.category?.subject || localizedText(bank?.subjects?.[0]?.name, "English")) === subjectKey
  );
  const topicNames = Array.isArray(selection.topicNames)
    ? selection.topicNames.map(nameKey).filter(Boolean)
    : [];
  if (!topicNames.length) return subjectBanks;
  const topicBanks = subjectBanks.filter((bank) =>
    topicNames.includes(nameKey(bank?.category?.topic))
  );
  return topicBanks.length ? topicBanks : subjectBanks;
}

export function combineTopicBanks(banks, category, subjectName) {
  const subjects = banks.flatMap((bank) => bank.subjects)
    .filter((subject) => localizedText(subject.name, "English") === subjectName);
  if (!subjects.length)
    throw new Error(`No saved topics were found for ${subjectName}. Refresh the list and try again.`);

  const topics = subjects.flatMap((subject) => subject.topics);
  if (new Set(topics.map((topic) => topic.id)).size !== topics.length)
    throw new Error("These saved banks contain duplicate topic IDs and can't be combined.");

  return {
    category,
    subjects: [{
      id: subjects[0].id,
      name: subjects[0].name,
      topics,
    }],
  };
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

export function selectQuestions(questions, count, order, random = Math.random) {
  const ordered = orderQuestions(questions, order, random);
  if (count === null || count === undefined || count === "all") return ordered;
  if (!/^[1-9]\d*$/.test(String(count)))
    throw new Error("Enter a whole number of questions.");
  const limit = Number(count);
  if (limit > ordered.length)
    throw new Error(`Only ${ordered.length} questions are available.`);
  return ordered.slice(0, limit);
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

export function filterAttemptRows(rows, filter) {
  if (filter === "All") return rows;
  if (filter === "Marked for review") return rows.filter((row) => row.flagged);
  const status = filter === "Unattempted" ? "Skipped" : filter;
  return rows.filter((row) => row.status === status);
}

