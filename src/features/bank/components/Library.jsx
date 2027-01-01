import { useEffect, useRef, useState } from "react";
import { BookOpen, CloudUpload, X } from "lucide-react";
import {
  EXAM_PRESETS,
  EXAM_STAGE_PRESETS,
  SUBJECT_PRESETS,
  localizedText,
  normalizeBank,
  omitWithdrawnQuestions,
  serializeSubjectBank,
} from "../model.js";
import {
  previewBank,
  removeExam,
  restoreExamList,
  saveBank,
  userMessage,
} from "../services/banksApi.js";
import {
  applyUploadChoice,
  CREATE_NEW_SUBJECT,
  isUploadSubjectSelected,
  isUploadTopicSelected,
  selectAllUploadSections,
  toggleUploadSubject,
  toggleUploadTopic,
} from "../uploadSelection.js";

const CREATE_NEW = CREATE_NEW_SUBJECT;
const OTHER_BANKS = "Other saved banks";
const NO_YEAR = "__no_year__";

function unique(values) {
  return [
    ...new Set(
      values.filter((value) => typeof value === "string" && value.trim()),
    ),
  ].sort((a, b) => a.localeCompare(b));
}

function orderedUnique(values) {
  return [
    ...new Set(
      values.filter((value) => typeof value === "string" && value.trim()),
    ),
  ];
}

function bankSubjects(bank) {
  return Array.isArray(bank?.subjects) ? bank.subjects : [];
}

function sectionName(value) {
  return typeof value === "string"
    ? value
    : localizedText(value?.name ?? value?.subject ?? value?.topic, "English");
}

function bankSubjectNames(bank) {
  return unique([
    bank.category?.subject,
    ...bankSubjects(bank).map(sectionName),
  ]);
}

function getUploadSubjects(upload) {
  if (upload.layout !== "questions" && upload.layout !== "topics")
    return normalizeBank(upload.content).subjects;
  const subject = upload.subjectChoice === CREATE_NEW
    ? upload.customSubject.trim()
    : upload.subjectChoice;
  if (!upload.examChoice || !upload.stageChoice || !subject) return [];
  return normalizeBank(upload.content, {
    exam: upload.examChoice,
    stage: upload.stageChoice,
    subject,
  }).subjects;
}

function prepareUploadBanks(upload) {
  let normalized;
  let exam;
  let stage;
  const selectedSubject = upload.subjectChoice === CREATE_NEW
    ? upload.customSubject.trim()
    : upload.subjectChoice;
  if (upload.layout === "topic" || upload.layout === "subject") {
    normalized = normalizeBank(upload.content);
    exam = upload.examChoice;
    stage = upload.stageChoice;
    if (!selectedSubject)
      throw new Error("Choose a subject for each selected bank file.");
    normalized.subjects = normalized.subjects.map((subject) =>
      localizedText(subject.name, "English") === selectedSubject
        ? subject
        : { ...subject, name: { en: selectedSubject, hi: "" } },
    );
  } else {
    exam = upload.examChoice;
    stage = upload.stageChoice;
    if (!exam || !stage)
      throw new Error(`Choose an exam and test for ${upload.name}.`);
    const category = { exam, stage };
    if (upload.layout === "questions" || upload.layout === "topics") {
      if (!selectedSubject)
        throw new Error(`Choose a subject for ${upload.name}.`);
      category.subject = selectedSubject;
    }
    normalized = normalizeBank(upload.content, category);
  }
  if (!exam || !stage)
    throw new Error(`Choose an exam and test for ${upload.name}.`);
  const selectedSubjects = normalized.subjects.filter((subject) =>
    isUploadSubjectSelected(upload, subject.id),
  );
  return selectedSubjects.flatMap((subject) => {
    const topics = subject.topics.filter((topic) =>
      isUploadTopicSelected(upload, subject.id, topic.id),
    );
    if (!topics.length) return [];
    return [{
      content: serializeSubjectBank(exam, stage, { ...subject, topics }),
      yearChoice: upload.yearChoice,
    }];
  });
}

async function parseUploadFile(file) {
  const parsed = JSON.parse(await file.text());
  const omittedQuestions = omitWithdrawnQuestions(parsed);
  let normalized;
  let layout;
  if (
    parsed &&
    typeof parsed.exam === "string" &&
    typeof parsed.stage === "string" &&
    parsed.subject &&
    Array.isArray(parsed.topics)
  ) {
    layout = "subject";
  } else if (
    parsed &&
    typeof parsed.exam === "string" &&
    typeof parsed.stage === "string" &&
    parsed.subject &&
    parsed.topic &&
    Array.isArray(parsed.questions)
  ) {
    layout = "topic";
  } else if (Array.isArray(parsed?.questions)) {
    layout = "questions";
  } else if (Array.isArray(parsed?.topics)) {
    layout = "topics";
  } else {
    layout = "subjects";
  }
  if (layout === "topic" || layout === "subject" || layout === "subjects") {
    normalized = normalizeBank(parsed);
  }
  if (layout === "questions" && parsed.questions.length === 0)
    throw new Error("Add at least one question to this file.");
  if (layout === "topics") {
    if (parsed.topics.length === 0)
      throw new Error("Add at least one topic to this file.");
    normalizeBank(parsed, {
      exam: "Upload",
      stage: "Upload",
      subject: "Upload",
    });
  }
  const category = normalized?.category || parsed?.category || {};
  const embeddedSubject = layout === "topic" || layout === "subject"
    ? normalized?.category?.subject
    : typeof category.subject === "string"
      ? category.subject
      : category.subject?.en || "";
  return {
    content: parsed,
    layout,
    omittedQuestions,
    name: file.name,
    examChoice: category.exam || "",
    stageChoice: category.stage || "",
    subjectChoice: layout === "subjects" ? "" : embeddedSubject,
    customSubject: "",
    yearChoice: Number.isInteger(parsed?.year) ? String(parsed.year) : "",
    subjectNames: layout === "subjects"
      ? normalized.subjects.map((subject) => localizedText(subject.name, "English"))
      : [],
  };
}

function reservePreviewPath(path, reservedPaths) {
  const match = path.match(/^(.*\/)(\d{3,})-(.+)\.json$/);
  if (!match) {
    reservedPaths.add(path);
    return path;
  }
  let version = Number(match[2]);
  let candidate = path;
  while (reservedPaths.has(candidate)) {
    version++;
    candidate = `${match[1]}${String(version).padStart(3, "0")}-${match[3]}.json`;
  }
  reservedPaths.add(candidate);
  return candidate;
}

function CategoryField({
  id,
  label,
  value,
  onChange,
  options,
  newLabel,
  customValue,
  onCustomChange,
  disabled,
}) {
  return (
    <div className="bank-setting">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      >
        <option value="">Choose {label.toLowerCase()}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
        {newLabel && <option value={CREATE_NEW}>{newLabel}</option>}
      </select>
      {newLabel && value === CREATE_NEW && (
        <input
          className="bank-custom-value"
          type="text"
          value={customValue}
          onChange={(event) => onCustomChange(event.target.value)}
          placeholder={newLabel.replace(/^Add /, "Enter ")}
          maxLength={80}
        />
      )}
    </div>
  );
}

export function Library({
  banks,
  exams,
  setExams,
  loading,
  refresh,
  loadAllTopics,
  error,
}) {
  const [uploads, setUploads] = useState([]);
  const [bulkSelection, setBulkSelection] = useState({
    examChoice: "",
    stageChoice: "",
    subjectChoice: "",
    customSubject: "",
    yearChoice: "",
  });
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [uploadPreview, setUploadPreview] = useState([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [previewRetry, setPreviewRetry] = useState(0);
  const [saving, setSaving] = useState(false);
  const [browseExam, setBrowseExam] = useState("");
  const [browseStage, setBrowseStage] = useState("");
  const [browseYear, setBrowseYear] = useState("");
  const [browseSubject, setBrowseSubject] = useState("");
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState("");
  const [deletingExam, setDeletingExam] = useState("");
  const [examError, setExamError] = useState("");
  const fileReadId = useRef(0);
  const uploadDialogRef = useRef(null);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedTopicIds, setSelectedTopicIds] = useState([]);

  const savedBanks = banks.map((bank) =>
    typeof bank === "string"
      ? { name: bank, category: null, subjects: [] }
      : bank,
  );
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from(
    { length: currentYear - 1999 + 1 },
    (_, index) => String(currentYear + 1 - index),
  );
  const examOptions = EXAM_PRESETS.filter((exam) => exams.includes(exam));
  const bulkExamOptions = orderedUnique([
    ...examOptions,
    bulkSelection.examChoice,
  ]);
  const bulkStageOptions = orderedUnique([
    ...Object.values(EXAM_STAGE_PRESETS).flat(),
    ...uploads.map((upload) => upload.stageChoice),
    bulkSelection.stageChoice,
  ]);
  const bulkSubjectOptions = orderedUnique([
    ...SUBJECT_PRESETS,
    ...savedBanks.flatMap(bankSubjectNames),
    ...uploads.map((upload) =>
      upload.subjectChoice === CREATE_NEW ? "" : upload.subjectChoice,
    ),
    bulkSelection.subjectChoice === CREATE_NEW ? "" : bulkSelection.subjectChoice,
  ]);
  const bulkYearOptions = bulkSelection.yearChoice &&
    !yearOptions.includes(bulkSelection.yearChoice)
    ? [bulkSelection.yearChoice, ...yearOptions]
    : yearOptions;
  const bankExam = (bank) =>
    exams.includes(bank.category?.exam) ? bank.category.exam : OTHER_BANKS;
  const availableSubjectContexts = [...new Map(
    savedBanks.flatMap((bank) =>
      bankSubjectNames(bank).map((subject) => {
        const entry = {
          subject,
          exam: bank.category?.exam || OTHER_BANKS,
          stage: bank.category?.stage || "Other",
          year: Number.isInteger(bank.year) ? String(bank.year) : NO_YEAR,
        };
        return [JSON.stringify(Object.values(entry)), entry];
      }),
    ),
  ).values()].sort((left, right) =>
    left.subject.localeCompare(right.subject) ||
    left.exam.localeCompare(right.exam) ||
    left.stage.localeCompare(right.stage) ||
    (left.year === NO_YEAR ? 1 : right.year === NO_YEAR ? -1 : Number(right.year) - Number(left.year)),
  );
  const availableSubjects = [...new Set(
    availableSubjectContexts.map((entry) => entry.subject),
  )].sort((left, right) => left.localeCompare(right));
  const subjectContexts = availableSubjectContexts.filter(
    (entry) => entry.subject === browseSubject,
  );
  const examBanks = savedBanks.filter((bank) => bankExam(bank) === browseExam);
  const browserStages = (EXAM_STAGE_PRESETS[browseExam] || []).filter((stage) =>
    examBanks.some((bank) => bank.category?.stage === stage),
  );
  const stageBanks = examBanks.filter(
    (bank) => (bank.category?.stage || "Other") === browseStage,
  );
  const browserYears = [
    ...unique(stageBanks
      .filter((bank) => Number.isInteger(bank.year))
      .map((bank) => String(bank.year)))
      .sort((a, b) => Number(b) - Number(a)),
    ...(stageBanks.some((bank) => !Number.isInteger(bank.year)) ? [NO_YEAR] : []),
  ];
  const yearBanks = browseYear
    ? stageBanks.filter((bank) => browseYear === NO_YEAR
      ? !Number.isInteger(bank.year)
      : String(bank.year) === browseYear)
    : stageBanks;
  const browserSubjects = orderedUnique([
    ...SUBJECT_PRESETS,
    ...yearBanks.flatMap(bankSubjectNames),
  ]).filter((subject) =>
    !SUBJECT_PRESETS.includes(subject) ||
    yearBanks.flatMap(bankSubjectNames).includes(subject),
  );
  const subjectBanks = yearBanks.filter((bank) =>
    bankSubjectNames(bank).includes(browseSubject),
  );
  const browserTopics = subjectBanks.flatMap((bank) => {
    const topics = bankSubjects(bank)
      .filter(
        (subject) =>
          !bank.category?.subject || sectionName(subject) === browseSubject,
      )
      .flatMap((subject) => Array.isArray(subject?.topics)
        ? subject.topics.map((topic) => ({
          topicId: topic.id,
          name: sectionName(topic),
        }))
        : [],
      );
    const availableTopics = topics.length
      ? topics
      : bank.category?.topic
        ? [{ topicId: bank.topicId, name: bank.category.topic }]
        : [];
    return availableTopics.map((topic) => ({
      ...topic,
      bank,
    }));
  });
  const omittedQuestionCount = uploads.reduce(
    (total, upload) => total + upload.omittedQuestions,
    0,
  );
  const examsInUse = new Set(
    savedBanks.map((bank) => bank.category?.exam).filter(Boolean),
  );

  useEffect(() => {
    const dialog = uploadDialogRef.current;
    if (!dialog) return;
    if (uploadOpen && !dialog.open) dialog.showModal();
    else if (!uploadOpen && dialog.open) dialog.close();
  }, [uploadOpen]);

  useEffect(() => {
    let cancelled = false;
    setUploadPreview([]);
    setPreviewError("");
    if (!uploads.length) {
      setPreviewLoading(false);
      return () => {
        cancelled = true;
      };
    }

    let subjectBanks;
    try {
      subjectBanks = uploads.flatMap((upload) =>
        prepareUploadBanks(upload),
      );
    } catch {
      setPreviewLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setPreviewLoading(true);
    Promise.all(
      subjectBanks.map(({ content }) =>
        previewBank(content).then(({ path }) => path),
      ),
    )
      .then((paths) => {
        if (!cancelled) {
          const reservedPaths = new Set(
            savedBanks.map((bank) => bank.path).filter(Boolean),
          );
          setUploadPreview(paths.map((path) =>
            reservePreviewPath(path, reservedPaths),
          ));
        }
      })
      .catch((reason) => {
        if (!cancelled)
          setPreviewError(
            userMessage(reason, "We couldn't preview the saved filenames."),
          );
      })
      .finally(() => {
        if (!cancelled) setPreviewLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [uploads, previewRetry, banks]);

  async function deleteExam(name) {
    if (deleteCandidate !== name) {
      setDeleteCandidate(name);
      setExamError("");
      return;
    }
    setDeletingExam(name);
    setExamError("");
    try {
      const data = await removeExam(name);
      if (!Array.isArray(data.exams))
        throw new Error(
          "The shared exam list didn't update. Please refresh and try again.",
        );
      setExams(data.exams);
      setDeleteCandidate("");
      if (bulkSelection.examChoice === name) {
        setBulkSelection({
          examChoice: "",
          stageChoice: "",
          subjectChoice: "",
          customSubject: "",
          yearChoice: bulkSelection.yearChoice,
        });
      }
      setUploads((current) => current.map((upload) =>
        upload.examChoice === name
          ? {
            ...upload,
            examChoice: "",
            stageChoice: "",
            subjectChoice: "",
            customSubject: "",
          }
          : upload,
      ));
      if (browseExam === name) {
        setBrowseExam("");
        setBrowseStage("");
        setBrowseYear("");
        setBrowseSubject("");
      }
      await refresh();
    } catch (reason) {
      setExamError(userMessage(reason, "We couldn't remove this exam."));
    } finally {
      setDeletingExam("");
    }
  }

  async function restoreExams() {
    setDeletingExam("restore");
    setExamError("");
    try {
      const data = await restoreExamList();
      if (!Array.isArray(data.exams))
        throw new Error(
          "The default exam list couldn't be restored. Please refresh and try again.",
        );
      setExams(data.exams);
      await refresh();
    } catch (reason) {
      setExamError(
        userMessage(reason, "We couldn't restore the default exam list."),
      );
    } finally {
      setDeletingExam("");
    }
  }

  async function readFiles(files) {
    const currentReadId = ++fileReadId.current;
    setUploads([]);
    setBulkSelection({
      examChoice: "",
      stageChoice: "",
      subjectChoice: "",
      customSubject: "",
      yearChoice: "",
    });
    setUploadError("");
    setUploadSuccess("");
    if (!files.length) return;
    try {
      const parsedUploads = [];
      for (const file of files) {
        try {
          parsedUploads.push(await parseUploadFile(file));
        } catch (reason) {
          const message = reason instanceof SyntaxError
            ? "This file isn't valid JSON. Please check it and try again."
            : userMessage(
                reason,
                "We couldn't open this file. Please choose a UTF-8 JSON file.",
              );
          throw new Error(`${file.name}: ${message}`);
        }
      }
      if (currentReadId !== fileReadId.current) return;
      setUploads(parsedUploads);
      setBulkSelection({
        examChoice: parsedUploads[0]?.examChoice || "",
        stageChoice: parsedUploads[0]?.stageChoice || "",
        subjectChoice: parsedUploads[0]?.subjectChoice || "",
        customSubject: parsedUploads[0]?.customSubject || "",
        yearChoice: parsedUploads[0]?.yearChoice || "",
      });
    } catch (reason) {
      if (currentReadId !== fileReadId.current) return;
      setUploadError(
        userMessage(reason, "We couldn't open the selected JSON files."),
      );
    }
  }

  function updateUpload(index, updates) {
    setUploads((current) => current.map((upload, uploadIndex) =>
      uploadIndex === index ? { ...upload, ...updates } : upload,
    ));
  }

  function applyToAllUploads(field) {
    setUploads((current) =>
      applyUploadChoice(current, field, bulkSelection[field], bulkSelection.customSubject),
    );
  }

  function updateSectionSelection(index, update) {
    setUploads((current) => current.map((upload, uploadIndex) =>
      uploadIndex === index ? update(upload) : upload,
    ));
  }

  async function saveUpload(event) {
    event.preventDefault();
    if (!uploads.length) return;
    setSaving(true);
    setUploadError("");
    setUploadSuccess("");
    let savedCount = 0;
    try {
      const subjectBanks = uploads.flatMap((upload) =>
        prepareUploadBanks(upload),
      );
      if (!subjectBanks.length)
        throw new Error("Add at least one topic before saving these files.");
      for (const bank of subjectBanks) {
        const content = bank.yearChoice
          ? { ...bank.content, year: Number(bank.yearChoice) }
          : bank.content;
        const { path } = await saveBank(content);
        savedCount++;
        const subjectId = bank.content.subject.id;
        const fileName = path?.split("/").at(-1);
        const expectedPrefix =
          `${bank.content.exam}/${bank.content.stage}/${subjectId}/`;
        if (
          !path?.startsWith(expectedPrefix) ||
          !new RegExp(`^(?:\\d{3,}-)?${subjectId}\\.json$`).test(fileName || "")
        )
          throw new Error(
            "The subject bank was saved to an unexpected location. Refresh the list before continuing.",
          );
      }
      await refresh();
      setUploadSuccess(
        `${savedCount} bank file${savedCount === 1 ? "" : "s"} saved successfully.`,
      );
    } catch (reason) {
      const message = userMessage(reason, "We couldn't save these question banks.");
      setUploadError(savedCount
        ? `Saved ${savedCount} bank file${savedCount === 1 ? "" : "s"} before the error. ${message} Refresh the list to see saved files.`
        : message);
    } finally {
      setSaving(false);
    }
  }

  async function openAllTopics(topicIds) {
    setLoadingSaved(true);
    try {
      const selectedTopics = browserTopics.filter(({ topicId }) =>
        topicIds.includes(topicId),
      );
      await loadAllTopics(
        [...new Set(selectedTopics.map(({ bank }) => bank.path).filter(Boolean))],
        {
          exam:
            browseExam === OTHER_BANKS
              ? subjectBanks[0]?.category?.exam
              : browseExam,
          stage: subjectBanks[0]?.category?.stage || browseStage,
          subject: browseSubject,
        },
        [...new Set(selectedTopics.map(({ topicId }) => topicId))],
      );
    } finally {
      setLoadingSaved(false);
    }
  }

  async function openSubjectQuiz() {
    setSelectedTopicIds(browserTopics.map(({ topicId }) => topicId));
    await openAllTopics(browserTopics.map(({ topicId }) => topicId));
  }

  function toggleSelectedTopic(topicId) {
    setSelectedTopicIds((current) =>
      current.includes(topicId)
        ? current.filter((id) => id !== topicId)
        : [...current, topicId],
    );
  }

  return (
    <section className="glass bank-card">
      <div className="bank-heading">
        <BookOpen aria-hidden="true" />
        <div>
          <h2>Question Bank</h2>
          <p>Choose a subject and topics to start a quiz.</p>
        </div>
        <button
          className="primary bank-upload-open"
          type="button"
          onClick={() => setUploadOpen(true)}
        >
          <CloudUpload size={18} />
          Upload JSON
        </button>
      </div>
      <div className="bank-library-grid">
        <section
          id="saved-banks-panel"
          tabIndex={0}
        >
          <h3 id="saved-bank-title">Subjects</h3>
          <p className="bank-hint">
            Choose a subject to view its topics. Filter by exam, test and year as needed.
          </p>
          {!loading && availableSubjects.length > 0 && (
            <div className="bank-browser">
              {!browseExam ? (
                <>
                  <h4>Available subjects</h4>
                  <div
                    className="bank-browser-tags"
                    role="group"
                    aria-label="Available subjects"
                  >
                    {availableSubjects.map((subject) => {
                      const contextCount = availableSubjectContexts.filter(
                        (context) => context.subject === subject,
                      ).length;
                      return (
                        <button
                          className="bank-tag bank-tag-subject bank-subject-option"
                          key={subject}
                          type="button"
                          onClick={() => {
                            const entry = availableSubjectContexts.find(
                              (context) => context.subject === subject,
                            );
                            if (!entry) return;
                            setBrowseExam(entry.exam);
                            setBrowseStage(entry.stage);
                            setBrowseYear(entry.year);
                            setBrowseSubject(subject);
                            setSelectedTopicIds([]);
                          }}
                        >
                          <strong>{subject}</strong>
                          <small>
                            {contextCount} exam / test / year option
                            {contextCount === 1 ? "" : "s"}
                          </small>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : (
                <>
                  <nav
                    className="bank-browser-crumbs"
                    aria-label="Saved bank location"
                  >
                    <button
                      className="link"
                      type="button"
                      onClick={() => {
                        setBrowseExam("");
                        setBrowseStage("");
                        setBrowseYear("");
                        setBrowseSubject("");
                        setSelectedTopicIds([]);
                      }}
                    >
                      Subjects
                    </button>
                    <span>›</span>
                    <strong>{browseExam}</strong>
                    {browseStage && (
                      <>
                        <span>›</span>
                        <button
                          className="link"
                          type="button"
                          onClick={() => {
                            setBrowseStage("");
                            setBrowseYear("");
                            setBrowseSubject("");
                            setSelectedTopicIds([]);
                          }}
                        >
                          {browseStage}
                        </button>
                      </>
                    )}
                    {browseSubject && (
                      <>
                        <span>›</span>
                        <strong>{browseSubject}</strong>
                      </>
                    )}
                  </nav>
                  {!browseStage && (
                    <>
                      <h4>Choose a test / stage</h4>
                      <div
                        className="bank-browser-tags"
                        role="group"
                        aria-label="Saved tests"
                      >
                        {browserStages.map((stage) => (
                          <button
                            className="bank-tag bank-tag-stage"
                            key={stage}
                            type="button"
                            onClick={() => {
                              setBrowseStage(stage);
                              setBrowseYear("");
                              setBrowseSubject("");
                              setSelectedTopicIds([]);
                            }}
                          >
                            {stage}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {browseStage && !browseSubject && (
                    <div className="bank-setting">
                      <h4 id="saved-bank-year-label">Filter by year</h4>
                      <div
                        className="bank-browser-tags"
                        role="group"
                        aria-labelledby="saved-bank-year-label"
                      >
                        <button
                          className={`bank-tag ${browseYear ? "bank-tag-year" : "bank-tag-all"}`}
                          type="button"
                          aria-pressed={!browseYear}
                          onClick={() => {
                            setBrowseYear("");
                            setBrowseSubject("");
                            setSelectedTopicIds([]);
                          }}
                        >
                          All years
                        </button>
                        {browserYears.map((year) => (
                          <button
                            className="bank-tag bank-tag-year"
                            key={year}
                            type="button"
                            aria-pressed={browseYear === year}
                            onClick={() => {
                              setBrowseYear(year);
                              setBrowseSubject("");
                              setSelectedTopicIds([]);
                            }}
                          >
                            {year === NO_YEAR ? "No year" : year}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                  {browseStage && !browseSubject && (
                    <>
                      <h4>Choose a subject</h4>
                      <div
                        className="bank-browser-tags"
                        role="group"
                        aria-label="Saved subjects"
                      >
                        {browserSubjects.map((subject) => (
                          <button
                            className="bank-tag bank-tag-subject"
                            key={subject}
                            type="button"
                            onClick={() => {
                              setBrowseSubject(subject);
                              setSelectedTopicIds([]);
                            }}
                          >
                            {subject}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {browseSubject && (
                    <>
                      <h4>Topics in {browseSubject}</h4>
                      {subjectContexts.length > 1 && (
                        <div className="bank-setting bank-subject-context">
                          <label htmlFor="bank-subject-context">
                            Exam, test and year
                          </label>
                          <select
                            id="bank-subject-context"
                            value={JSON.stringify([browseExam, browseStage, browseYear])}
                            onChange={(event) => {
                              const context = subjectContexts.find((entry) =>
                                JSON.stringify([entry.exam, entry.stage, entry.year]) === event.target.value,
                              );
                              if (!context) return;
                              setBrowseExam(context.exam);
                              setBrowseStage(context.stage);
                              setBrowseYear(context.year);
                              setSelectedTopicIds([]);
                            }}
                          >
                            {subjectContexts.map((context) => (
                              <option
                                key={`${context.exam}-${context.stage}-${context.year}`}
                                value={JSON.stringify([context.exam, context.stage, context.year])}
                              >
                                {context.exam} · {context.stage} · {context.year === NO_YEAR ? "No year" : context.year}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                      <div className="bank-topic-list bank-selectable-topics">
                        {browserTopics.map(({ name, topicId, bank }, index) => (
                          <label
                            className="bank-topic"
                            key={`${bank.path || bank.name}:${topicId || name}:${index}`}
                          >
                            <input
                              type="checkbox"
                              checked={selectedTopicIds.includes(topicId)}
                              disabled={loadingSaved || !topicId}
                              onChange={() => toggleSelectedTopic(topicId)}
                            />
                            <span>{name}</span>
                          </label>
                        ))}
                      </div>
                      <p className="bank-hint" aria-live="polite">
                        {selectedTopicIds.length} topic{selectedTopicIds.length === 1 ? "" : "s"} selected.
                      </p>
                      <div className="bank-topic-actions">
                        <button
                          className="secondary"
                          type="button"
                          disabled={loadingSaved || !browserTopics.length}
                          onClick={openSubjectQuiz}
                        >
                          {loadingSaved ? "Loading…" : `Attempt subject (${browserTopics.length} topics)`}
                        </button>
                        <button
                          className="primary"
                          type="button"
                          disabled={loadingSaved || !selectedTopicIds.length}
                          onClick={() => openAllTopics(selectedTopicIds)}
                        >
                          {loadingSaved
                            ? "Loading…"
                            : `Attempt selected topics (${selectedTopicIds.length})`}
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          )}
          <button
            className="link bank-refresh"
            type="button"
            onClick={refresh}
            disabled={loading}
          >
            {loading ? "Loading banks…" : "Refresh list"}
          </button>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          {!loading && !availableSubjects.length && !error && (
            <p className="bank-hint">
              No saved banks yet. Upload a JSON bank to create one.
            </p>
          )}
        </section>
      </div>
      <dialog
        ref={uploadDialogRef}
        className="bank-upload-dialog"
        aria-labelledby="bank-upload-title"
        onClose={() => setUploadOpen(false)}
        onCancel={() => setUploadOpen(false)}
      >
        <div className="bank-upload-dialog-content">
          <div className="bank-upload-dialog-heading">
            <h2 id="bank-upload-title">Upload question bank JSON</h2>
            <button
              className="icon"
              type="button"
              aria-label="Close upload dialog"
              onClick={() => setUploadOpen(false)}
            >
              <X size={20} />
            </button>
          </div>
          <details className="bank-upload-instructions" open>
            <summary>JSON upload instructions and examples</summary>
            <div className="bank-upload-instructions-body">
              <p>
                Upload one or more UTF-8 <code>.json</code> files. A file may
                contain one topic, a list of topics for one subject, or multiple
                subjects with their topics. After choosing files, select which
                subjects and topics to save; all are selected by default.
              </p>
              <ol>
                <li>Choose an exam and test/stage for each file.</li>
                <li>
                  For a topics-only or questions-only file, choose the subject.
                  Files that already include their subject keep it from JSON.
                </li>
                <li>
                  Each question needs bilingual question text, 2–4 options and
                  one correct option letter (<code>A</code>–<code>D</code>).
                  English and Hindi can be plain strings or{" "}
                  <code>{'{"en":"...","hi":"..."}'}</code> objects.
                </li>
                <li>
                  IDs, labels, explanations and the year tag are optional.
                  You may select multiple files and apply shared settings to
                  them before saving.
                </li>
              </ol>
              <p>Topics-only file example (choose exam, stage and subject here):</p>
              <pre><code>{`{
  "topics": [
    {
      "name": { "en": "Algebra", "hi": "बीजगणित" },
      "questions": [
        {
          "question": { "en": "What is 2 + 2?", "hi": "2 + 2 कितना है?" },
          "options": [
            { "key": "A", "en": "3", "hi": "३" },
            { "key": "B", "en": "4", "hi": "४" }
          ],
          "answer": "B",
          "explanation": { "en": "Add the numbers.", "hi": "संख्याओं को जोड़ें।" }
        }
      ]
    }
  ]
}`}</code></pre>
              <p>
                A complete file can contain multiple subjects; each subject has
                topics, and each topic has questions:
              </p>
              <pre><code>{`{
  "subjects": [
    {
      "name": { "en": "Mathematics", "hi": "गणित" },
      "topics": [
        {
          "name": { "en": "Algebra", "hi": "बीजगणित" },
          "questions": [
            {
              "question": { "en": "What is 2 + 2?", "hi": "2 + 2 कितना है?" },
              "options": [
                { "en": "3", "hi": "३" },
                { "en": "4", "hi": "४" }
              ],
              "answer": "B"
            }
          ]
        }
      ]
    }
  ]
}`}</code></pre>
              <p>
                You can also upload a single <code>questions</code> array (one
                mixed topic) or a standalone topic file. In either case, the
                exam, stage, subject and year can be selected in the form.
              </p>
              <pre><code>{`{
  "exam": "rrb-je",
  "stage": "cbt-1",
  "subject": { "id": "mathematics", "en": "Mathematics", "hi": "गणित" },
  "topic": { "id": "algebra", "en": "Algebra", "hi": "बीजगणित" },
  "questions": [
    {
      "title": { "en": "What is 2 + 2?", "hi": "2 + 2 कितना है?" },
      "options": [
        { "key": "A", "en": "3", "hi": "३" },
        { "key": "B", "en": "4", "hi": "४" }
      ],
      "answers": ["B"]
    }
  ]
}`}</code></pre>
              <p>
                Question prompts accept <code>question</code>, <code>text</code>,
                <code>prompt</code> or <code>title</code>. The correct choice
                accepts <code>answer</code>, <code>correctAnswer</code> or a
                one-item <code>answers</code> array. IDs and labels are generated
                if omitted. Explanations are optional. Each saved subject is
                stored separately, and repeated uploads get the next numbered
                filename. The optional year tag can filter banks later.
              </p>
            </div>
          </details>
          <p className="bank-hint">
            Choose the exam, stage, subject and year separately for each file.
            Values found in a file are preselected.
          </p>
          <form
            id="upload-banks-panel"
            className="bank-upload"
            onSubmit={saveUpload}
          >
          <details className="bank-exam-management">
            <summary>Manage exam list</summary>
            <p className="bank-hint">
              An exam can only be removed when no saved question bank uses it.
            </p>
            {!exams.length && (
              <p className="bank-hint">
                No exams are available. Restore the default list to upload new
                banks.
              </p>
            )}
            {exams.length !== EXAM_PRESETS.length && (
              <button
                className="link"
                type="button"
                disabled={!!deletingExam}
                onClick={restoreExams}
              >
                {deletingExam === "restore"
                  ? "Restoring…"
                  : "Restore default exams"}
              </button>
            )}
            <ul>
              {exams.map((exam) => {
                const inUse = examsInUse.has(exam);
                const confirming = deleteCandidate === exam;
                return (
                  <li key={exam}>
                    <span>
                      {exam} — {inUse ? "has saved banks" : "no saved banks"}
                    </span>
                    {confirming ? (
                      <div className="bank-delete-actions">
                        <button
                          className="link"
                          type="button"
                          onClick={() => setDeleteCandidate("")}
                        >
                          Cancel
                        </button>
                        <button
                          className="secondary"
                          type="button"
                          disabled={!!deletingExam}
                          onClick={() => deleteExam(exam)}
                        >
                          {deletingExam === exam ? "Removing…" : "Confirm"}
                        </button>
                      </div>
                    ) : (
                      <button
                        className="link bank-delete"
                        type="button"
                        disabled={inUse || !!deletingExam}
                        onClick={() => deleteExam(exam)}
                      >
                        Delete
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
            {examError && (
              <p className="error" role="alert">
                {examError}
              </p>
            )}
          </details>
          <label htmlFor="bank-file">JSON file</label>
          <input
            id="bank-file"
            type="file"
            accept=".json,application/json"
            multiple
            onChange={(event) =>
              readFiles(Array.from(event.target.files || []))
            }
          />
          {!!uploads.length && (
            <div className="bank-hint" role="status">
              <p>
                {uploads.length} JSON file{uploads.length === 1 ? "" : "s"} selected:
              </p>
              <ul>
                {uploads.map((upload, index) => (
                  <li key={`${upload.name}-${index}`}>{upload.name}</li>
                ))}
              </ul>
            </div>
          )}
          {uploads.length > 1 && (
            <section className="bank-upload-bulk" aria-label="Shared upload settings">
              <h4>Apply a setting to multiple files</h4>
              <p className="bank-hint">
                Choose a value and apply it to all files, or set each file below.
                Subject applies only to files with a selectable subject.
              </p>
              <div className="bank-upload-bulk-fields">
                <div className="bank-upload-bulk-field">
                  <CategoryField
                    id="upload-bulk-exam"
                    label="Exam"
                    value={bulkSelection.examChoice}
                    onChange={(value) => setBulkSelection((current) => ({
                      ...current,
                      examChoice: value,
                      stageChoice: "",
                      subjectChoice: "",
                      customSubject: "",
                    }))}
                    options={bulkExamOptions}
                  />
                  <button
                    className="secondary"
                    type="button"
                    disabled={saving || !bulkSelection.examChoice}
                    onClick={() => applyToAllUploads("examChoice")}
                  >
                    Apply exam to all
                  </button>
                </div>
                <div className="bank-upload-bulk-field">
                  <CategoryField
                    id="upload-bulk-stage"
                    label="Test / stage"
                    value={bulkSelection.stageChoice}
                    onChange={(value) => setBulkSelection((current) => ({
                      ...current,
                      stageChoice: value,
                      subjectChoice: "",
                      customSubject: "",
                    }))}
                    options={bulkStageOptions}
                    disabled={!bulkSelection.examChoice}
                  />
                  <button
                    className="secondary"
                    type="button"
                    disabled={saving || !bulkSelection.stageChoice}
                    onClick={() => applyToAllUploads("stageChoice")}
                  >
                    Apply stage to all
                  </button>
                </div>
                <div className="bank-upload-bulk-field">
                  <CategoryField
                    id="upload-bulk-subject"
                    label="Subject"
                    value={bulkSelection.subjectChoice}
                    onChange={(value) => setBulkSelection((current) => ({
                      ...current,
                      subjectChoice: value,
                      ...(value === CREATE_NEW ? {} : { customSubject: "" }),
                    }))}
                    options={bulkSubjectOptions}
                    newLabel="Add a new subject"
                    customValue={bulkSelection.customSubject}
                    onCustomChange={(value) =>
                      setBulkSelection((current) => ({
                        ...current,
                        customSubject: value,
                      }))
                    }
                    disabled={!bulkSelection.stageChoice}
                  />
                  <button
                    className="secondary"
                    type="button"
                    disabled={
                      saving ||
                      !bulkSelection.subjectChoice ||
                      (bulkSelection.subjectChoice === CREATE_NEW &&
                        !bulkSelection.customSubject.trim()) ||
                      uploads.every((upload) => upload.layout === "subjects")
                    }
                    onClick={() => applyToAllUploads("subjectChoice")}
                  >
                    Apply subject to all
                  </button>
                </div>
                <div className="bank-upload-bulk-field">
                  <div className="bank-setting">
                    <label htmlFor="upload-bulk-year">Year tag (optional)</label>
                    <select
                      id="upload-bulk-year"
                      value={bulkSelection.yearChoice}
                      onChange={(event) => setBulkSelection((current) => ({
                        ...current,
                        yearChoice: event.target.value,
                      }))}
                    >
                      <option value="">No year</option>
                      {bulkYearOptions.map((year) => (
                        <option key={year} value={year}>{year}</option>
                      ))}
                    </select>
                  </div>
                  <button
                    className="secondary"
                    type="button"
                    disabled={saving}
                    onClick={() => applyToAllUploads("yearChoice")}
                  >
                    Apply year to all
                  </button>
                </div>
              </div>
            </section>
          )}
          {uploads.map((upload, index) => {
            const uploadSubjects = getUploadSubjects(upload);
            const fileExamOptions = orderedUnique([
              ...examOptions,
              upload.examChoice,
            ]);
            const fileStageOptions = orderedUnique([
              ...(EXAM_STAGE_PRESETS[upload.examChoice] || []),
              upload.stageChoice,
            ]);
            const fileSubjectOptions = orderedUnique([
              ...SUBJECT_PRESETS,
              ...savedBanks
                .filter((bank) =>
                  bank.category?.exam === upload.examChoice &&
                  bank.category?.stage === upload.stageChoice,
                )
                .flatMap((bank) => [
                  bank.category?.subject,
                  ...bankSubjects(bank).map(sectionName),
                ]),
              upload.subjectChoice === CREATE_NEW ? "" : upload.subjectChoice,
            ]);
            const fileYearOptions = upload.yearChoice &&
              !yearOptions.includes(upload.yearChoice)
              ? [upload.yearChoice, ...yearOptions]
              : yearOptions;
            return (
              <section className="bank-upload-file" key={`${upload.name}-${index}`}>
                <h4>{upload.name}</h4>
                <div className="bank-upload-file-fields">
                  <CategoryField
                    id={`upload-exam-${index}`}
                    label="Exam"
                    value={upload.examChoice}
                    onChange={(value) => updateUpload(index, {
                      examChoice: value,
                      stageChoice: "",
                      subjectChoice: "",
                      customSubject: "",
                    })}
                    options={fileExamOptions}
                  />
                  <CategoryField
                    id={`upload-stage-${index}`}
                    label="Test / stage"
                    value={upload.stageChoice}
                    onChange={(value) => updateUpload(index, {
                      stageChoice: value,
                      subjectChoice: "",
                      customSubject: "",
                    })}
                    options={fileStageOptions}
                    disabled={!upload.examChoice}
                  />
                  {upload.layout === "subjects" ? (
                    <div className="bank-setting">
                      <label htmlFor={`upload-subject-${index}`}>Subject</label>
                      <select id={`upload-subject-${index}`} disabled value="">
                        <option value="">Included in JSON</option>
                      </select>
                    </div>
                  ) : (
                    <CategoryField
                      id={`upload-subject-${index}`}
                      label="Subject"
                      value={upload.subjectChoice}
                      onChange={(value) => updateUpload(index, {
                        subjectChoice: value,
                        ...(value === CREATE_NEW ? {} : { customSubject: "" }),
                      })}
                      options={fileSubjectOptions}
                      newLabel="Add a new subject"
                      customValue={upload.customSubject}
                      onCustomChange={(value) =>
                        updateUpload(index, { customSubject: value })
                      }
                      disabled={!upload.stageChoice}
                    />
                  )}
                  <div className="bank-setting">
                    <label htmlFor={`upload-year-${index}`}>
                      Year tag (optional)
                    </label>
                    <select
                      id={`upload-year-${index}`}
                      value={upload.yearChoice}
                      onChange={(event) =>
                        updateUpload(index, { yearChoice: event.target.value })
                      }
                    >
                      <option value="">No year</option>
                      {fileYearOptions.map((year) => (
                        <option key={year} value={year}>
                          {year}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {upload.layout === "subjects" && (
                  <p className="bank-hint">
                    Subjects in this file: {upload.subjectNames.join(", ")}
                  </p>
                )}
                {uploadSubjects.length > 0 && (
                  <fieldset className="bank-upload-sections">
                    <legend>Select subjects and topics to save</legend>
                    <div className="bank-upload-section-actions">
                      <button
                        className="link"
                        type="button"
                        disabled={saving}
                        onClick={() => updateSectionSelection(
                          index,
                          (current) => selectAllUploadSections(
                            current,
                            true,
                            uploadSubjects,
                          ),
                        )}
                      >
                        Select all
                      </button>
                      <button
                        className="link"
                        type="button"
                        disabled={saving}
                        onClick={() => updateSectionSelection(
                          index,
                          (current) => selectAllUploadSections(
                            current,
                            false,
                            uploadSubjects,
                          ),
                        )}
                      >
                        Clear all
                      </button>
                    </div>
                    {uploadSubjects.map((subject) => (
                      <div className="bank-upload-subject" key={subject.id}>
                        <label className="bank-upload-subject-choice">
                          <input
                            type="checkbox"
                            checked={isUploadSubjectSelected(upload, subject.id)}
                            disabled={saving}
                            onChange={() => updateSectionSelection(
                              index,
                              (current) => toggleUploadSubject(
                                current,
                                subject.id,
                                uploadSubjects,
                              ),
                            )}
                          />
                          <strong>{localizedText(subject.name, "Both")}</strong>
                        </label>
                        <div className="bank-upload-topic-choices">
                          {subject.topics.map((topic) => (
                            <label key={topic.id}>
                              <input
                                type="checkbox"
                                checked={isUploadTopicSelected(upload, subject.id, topic.id)}
                                disabled={saving || !isUploadSubjectSelected(upload, subject.id)}
                                onChange={() => updateSectionSelection(
                                  index,
                                  (current) => toggleUploadTopic(
                                    current,
                                    subject.id,
                                    topic.id,
                                    uploadSubjects,
                                  ),
                                )}
                              />
                              <span>
                                {localizedText(topic.name, "Both")}
                                <small>
                                  {topic.questions.length} question{topic.questions.length === 1 ? "" : "s"}
                                </small>
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </fieldset>
                )}
              </section>
            );
          })}
          {omittedQuestionCount > 0 && (
            <p className="bank-hint" role="status">
              {omittedQuestionCount} question
              {omittedQuestionCount === 1 ? "" : "s"} marked
              “Dropped by RRB” without an answer will be omitted.
            </p>
          )}
          {!!uploads.length && (
            <>
              <p className="bank-hint">
                Each selected JSON is saved separately. Files for the same
                subject receive the next available numbered filenames.
              </p>
              {previewLoading && (
                <p className="bank-hint">Checking saved filenames…</p>
              )}
              {uploadPreview.length > 0 && (
                <>
                  <p className="bank-hint">Files to be saved:</p>
                  <ul className="bank-hint" aria-label="Files to be saved">
                    {uploadPreview.map((path) => (
                      <li key={path}>
                        <code>data/{path}</code>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </>
          )}
          {previewError && (
            <>
              <p className="error" role="alert">
                {previewError}
              </p>
              <button
                className="link"
                type="button"
                onClick={() => setPreviewRetry((value) => value + 1)}
              >
                Retry filename preview
              </button>
            </>
          )}
          {uploadError && (
            <p className="error" role="alert">
              {uploadError}
            </p>
          )}
          {uploadSuccess && (
            <p className="bank-hint" role="status">
              {uploadSuccess}
            </p>
          )}
          <p className="bank-hint">
            Subject files are stored under
            data/&lt;exam&gt;/&lt;stage&gt;/&lt;subject&gt;/001-&lt;subject&gt;.json.
          </p>
          <button
            className="primary bank-full"
            type="submit"
            disabled={!uploads.length || saving || previewLoading || !!previewError}
          >
            <CloudUpload size={18} />
            {saving
              ? "Saving…"
              : uploads.length > 1
                ? `Save ${uploads.length} files to Library`
                : "Save to Library"}
          </button>
          </form>
        </div>
      </dialog>
    </section>
  );
}
