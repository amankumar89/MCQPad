import { useState } from "react";
import { BookOpen, CloudUpload } from "lucide-react";
import {
  EXAM_PRESETS,
  MIXED_TOPIC,
  STAGE_PRESETS,
  SUBJECT_PRESETS,
  localizedText,
  normalizeBank,
  serializeTopicBank,
  topicBankPath,
} from "../model.js";
import {
  removeExam,
  restoreExamList,
  saveBank,
  userMessage,
} from "../services/banksApi.js";

const CREATE_NEW = "__create_new__";
const OTHER_BANKS = "Other saved banks";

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
  loadBank,
  loadAllTopics,
  error,
}) {
  const [upload, setUpload] = useState(null);
  const [uploadError, setUploadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [examChoice, setExamChoice] = useState("");
  const [stageChoice, setStageChoice] = useState("");
  const [customStage, setCustomStage] = useState("");
  const [subjectChoice, setSubjectChoice] = useState("");
  const [customSubject, setCustomSubject] = useState("");
  const [topicChoice, setTopicChoice] = useState("");
  const [customTopic, setCustomTopic] = useState("");
  const [browseExam, setBrowseExam] = useState("");
  const [browseStage, setBrowseStage] = useState("");
  const [browseSubject, setBrowseSubject] = useState("");
  const [loadingSaved, setLoadingSaved] = useState(false);
  const [deleteCandidate, setDeleteCandidate] = useState("");
  const [deletingExam, setDeletingExam] = useState("");
  const [examError, setExamError] = useState("");

  const savedBanks = banks.map((bank) =>
    typeof bank === "string"
      ? { name: bank, category: null, subjects: [] }
      : bank,
  );
  const selectedExam = examChoice;
  const selectedStage =
    stageChoice === CREATE_NEW ? customStage.trim() : stageChoice;
  const selectedSubject =
    subjectChoice === CREATE_NEW ? customSubject.trim() : subjectChoice;
  const selectedTopic =
    topicChoice === CREATE_NEW ? customTopic.trim() : topicChoice;
  const examOptions = exams;
  const stageOptions = unique([
    ...STAGE_PRESETS,
    ...savedBanks
      .filter((bank) => bank.category?.exam === selectedExam)
      .map((bank) => bank.category?.stage),
  ]);
  const subjectOptions = orderedUnique([
    ...SUBJECT_PRESETS,
    ...savedBanks
      .filter(
        (bank) =>
          bank.category?.exam === selectedExam &&
          bank.category?.stage === selectedStage,
      )
      .flatMap((bank) => [
        bank.category?.subject,
        ...bankSubjects(bank).map(sectionName),
      ]),
  ]);
  const topicOptions = unique([
    MIXED_TOPIC,
    ...savedBanks
      .filter(
        (bank) =>
          bank.category?.exam === selectedExam &&
          bank.category?.stage === selectedStage,
      )
      .flatMap((bank) => {
        const categoryTopic = bank.category?.topic;
        const nestedTopics = bankSubjects(bank)
          .filter(
            (subject) =>
              !selectedSubject ||
              bank.category?.subject === selectedSubject ||
              sectionName(subject) === selectedSubject,
          )
          .flatMap((subject) =>
            Array.isArray(subject?.topics)
              ? subject.topics.map(sectionName)
              : [],
          );
        return [categoryTopic, ...nestedTopics];
      }),
  ]);

  const bankExam = (bank) =>
    exams.includes(bank.category?.exam) ? bank.category.exam : OTHER_BANKS;
  const browserExams = unique(savedBanks.map(bankExam));
  const examBanks = savedBanks.filter((bank) => bankExam(bank) === browseExam);
  const browserStages = unique(
    examBanks.map((bank) => bank.category?.stage || "Other"),
  );
  const stageBanks = examBanks.filter(
    (bank) => (bank.category?.stage || "Other") === browseStage,
  );
  const browserSubjects = orderedUnique([
    ...SUBJECT_PRESETS,
    ...stageBanks.flatMap(bankSubjectNames),
  ]).filter((subject) =>
    !SUBJECT_PRESETS.includes(subject) ||
    stageBanks.flatMap(bankSubjectNames).includes(subject),
  );
  const subjectBanks = stageBanks.filter((bank) =>
    bankSubjectNames(bank).includes(browseSubject),
  );
  const browserTopics = subjectBanks.flatMap((bank) => {
    const nestedTopics = bankSubjects(bank)
      .filter(
        (subject) =>
          !bank.category?.subject || sectionName(subject) === browseSubject,
      )
      .flatMap((subject) =>
        Array.isArray(subject?.topics) ? subject.topics.map(sectionName) : [],
      );
    return unique([bank.category?.topic, ...nestedTopics]).map((name) => ({
      name,
      bank,
    }));
  });
  const containsTree = upload?.layout === "subjects";
  const examsInUse = new Set(
    savedBanks.map((bank) => bank.category?.exam).filter(Boolean),
  );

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
      if (examChoice === name) {
        setExamChoice("");
        setStageChoice("");
        setSubjectChoice("");
        setTopicChoice("");
      }
      if (browseExam === name) {
        setBrowseExam("");
        setBrowseStage("");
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

  async function readFile(file) {
    setUpload(null);
    setUploadError("");
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const layout =
        parsed &&
        typeof parsed.exam === "string" &&
        typeof parsed.stage === "string" &&
        parsed.subject &&
        parsed.topic &&
        Array.isArray(parsed.questions)
          ? "topic"
          : Array.isArray(parsed?.questions)
            ? "questions"
            : "subjects";
      if (layout === "topic") normalizeBank(parsed);
      if (layout === "questions" && parsed.questions.length === 0)
        throw new Error("Add at least one question to this file.");
      if (layout === "subjects") {
        normalizeBank(parsed);
        setSubjectChoice("");
        setTopicChoice("");
      }
      setUpload({ content: parsed, layout });
    } catch (reason) {
      setUploadError(
        reason instanceof SyntaxError
          ? "This file isn't valid JSON. Please check it and try again."
          : userMessage(
              reason,
              "We couldn't open this file. Please choose a UTF-8 JSON file.",
            ),
      );
    }
  }

  async function saveUpload(event) {
    event.preventDefault();
    if (!upload) return;
    setSaving(true);
    setUploadError("");
    try {
      let topicBanks;
      if (upload.layout === "topic") {
        topicBanks = [{ content: upload.content }];
      } else {
        const exam = selectedExam;
        const stage = selectedStage;
        if (!exam || !stage)
          throw new Error("Choose an exam and test before saving this bank.");
        const category = { exam, stage };
        if (upload.layout === "questions") {
          if (!selectedSubject || !selectedTopic)
            throw new Error(
              "Choose a subject and topic, or select Mixed Questions.",
            );
          category.subject = selectedSubject;
          if (selectedTopic !== MIXED_TOPIC) category.topic = selectedTopic;
        }
        const normalized = normalizeBank(upload.content, category);
        topicBanks = normalized.subjects.flatMap((subject) =>
          subject.topics.map((topic) => ({
            content: serializeTopicBank(exam, stage, subject, topic),
          })),
        );
      }
      let last;
      for (const bank of topicBanks) {
        const { path } = await saveBank(bank.content);
        if (path !== topicBankPath(bank.content))
          throw new Error(
            "The topic bank was saved to an unexpected location. Refresh the list before continuing.",
          );
        last = { path, normalized: normalizeBank(bank.content) };
      }
      if (!last)
        throw new Error("Add at least one topic before saving this bank.");
      await refresh();
      loadBank(last.path, last.normalized);
    } catch (reason) {
      setUploadError(
        userMessage(reason, "We couldn't save this question bank."),
      );
    } finally {
      setSaving(false);
    }
  }

  async function openSavedBank(bank, selection) {
    setLoadingSaved(true);
    try {
      await loadBank(bank.path || bank.name, undefined, selection);
    } finally {
      setLoadingSaved(false);
    }
  }

  async function openAllTopics() {
    setLoadingSaved(true);
    try {
      await loadAllTopics(
        [...new Set(subjectBanks.map((bank) => bank.path).filter(Boolean))],
        {
          exam:
            browseExam === OTHER_BANKS
              ? subjectBanks[0]?.category?.exam
              : browseExam,
          stage: subjectBanks[0]?.category?.stage || browseStage,
          subject: browseSubject,
        },
      );
    } finally {
      setLoadingSaved(false);
    }
  }

  return (
    <section className="glass bank-card">
      <div className="bank-heading">
        <BookOpen aria-hidden="true" />
        <div>
          <h2>Question Bank</h2>
          <p>Choose a saved bank or add a JSON question bank.</p>
        </div>
      </div>
      <div className="bank-library-grid">
        <section aria-labelledby="saved-bank-title">
          <h3 id="saved-bank-title">Saved banks</h3>
          <p className="bank-hint">Browse by exam, test, subject, and topic.</p>
          {!loading && browserExams.length > 0 && (
            <div className="bank-browser">
              {!browseExam ? (
                <>
                  <h4>Choose an exam</h4>
                  <div
                    className="bank-browser-tags"
                    role="group"
                    aria-label="Saved exams"
                  >
                    {browserExams.map((exam) => (
                      <button
                        className="bank-tag bank-tag-exam"
                        key={exam}
                        type="button"
                        onClick={() => {
                          setBrowseExam(exam);
                          setBrowseStage("");
                          setBrowseSubject("");
                        }}
                      >
                        {exam}
                      </button>
                    ))}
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
                        setBrowseSubject("");
                      }}
                    >
                      Exams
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
                            setBrowseSubject("");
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
                              setBrowseSubject("");
                            }}
                          >
                            {stage}
                          </button>
                        ))}
                      </div>
                    </>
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
                            onClick={() => setBrowseSubject(subject)}
                          >
                            {subject}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {browseSubject && (
                    <>
                      <h4>Choose a topic</h4>
                      <div
                        className="bank-browser-tags"
                        role="group"
                        aria-label="Saved topics"
                      >
                        <button
                          className="bank-tag bank-tag-all"
                          type="button"
                          disabled={
                            loadingSaved ||
                            !subjectBanks.some((bank) => bank.path)
                          }
                          onClick={openAllTopics}
                        >
                          {loadingSaved
                            ? "Loading…"
                            : `All topics (${browserTopics.length})`}
                        </button>
                        {browserTopics.map(({ name, bank }) => (
                          <button
                            className="bank-tag bank-tag-topic"
                            key={`${bank.path || bank.name}:${name}`}
                            type="button"
                            disabled={loadingSaved}
                            onClick={() =>
                              openSavedBank(bank, {
                                subject: browseSubject,
                                topic: name,
                              })
                            }
                          >
                            {name}
                          </button>
                        ))}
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
          {!loading && !browserExams.length && !error && (
            <p className="bank-hint">
              No saved banks yet. Upload a JSON bank to create one.
            </p>
          )}
        </section>
        <form className="bank-upload" onSubmit={saveUpload}>
          <h3>Upload a JSON bank</h3>
          {upload?.layout === "topic" ? (
            <p className="bank-hint">
              This topic file's exam, stage, subject and topic IDs determine its
              saved folder.
            </p>
          ) : (
            <>
              <CategoryField
                id="upload-exam"
                label="Exam"
                value={examChoice}
                onChange={(value) => {
                  setExamChoice(value);
                  setStageChoice("");
                  setSubjectChoice("");
                  setTopicChoice("");
                }}
                options={examOptions}
              />
              <details className="bank-exam-management">
                <summary>Manage exam list</summary>
                <p className="bank-hint">
                  An exam can only be removed when no saved question bank uses
                  it.
                </p>
                {!exams.length && (
                  <p className="bank-hint">
                    No exams are available. Restore the default list to upload
                    new banks.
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
                          {exam} —{" "}
                          {inUse ? "has saved banks" : "no saved banks"}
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
              <CategoryField
                id="upload-stage"
                label="Test / stage"
                value={stageChoice}
                onChange={(value) => {
                  setStageChoice(value);
                  setSubjectChoice("");
                  setTopicChoice("");
                }}
                options={stageOptions}
                newLabel="Add another test / stage"
                customValue={customStage}
                onCustomChange={setCustomStage}
                disabled={!selectedExam}
              />
              <CategoryField
                id="upload-subject"
                label="Subject"
                value={subjectChoice}
                onChange={(value) => {
                  setSubjectChoice(value);
                  setTopicChoice("");
                }}
                options={subjectOptions}
                newLabel="Add a new subject"
                customValue={customSubject}
                onCustomChange={setCustomSubject}
                disabled={!selectedStage || containsTree}
              />
              <CategoryField
                id="upload-topic"
                label="Topic or question mix"
                value={topicChoice}
                onChange={setTopicChoice}
                options={topicOptions}
                newLabel="Add a new topic"
                customValue={customTopic}
                onCustomChange={setCustomTopic}
                disabled={!selectedSubject || containsTree}
              />
              {containsTree && (
                <p className="bank-hint">
                  This file already has its own subjects and topics. They will
                  be kept as they are.
                </p>
              )}
            </>
          )}
          <label htmlFor="bank-file">JSON file</label>
          <input
            id="bank-file"
            type="file"
            accept=".json,application/json"
            onChange={(event) => readFile(event.target.files?.[0])}
          />
          {upload && (
            <p className="bank-hint">
              {upload.layout === "topic"
                ? "Ready to save this topic bank."
                : upload.layout === "subjects"
                  ? "Each subject/topic in this file will be saved as its own topic bank."
                  : "Ready to save these questions as one topic bank."}
            </p>
          )}
          {uploadError && (
            <p className="error" role="alert">
              {uploadError}
            </p>
          )}
          <p className="bank-hint">
            Topic files are stored under
            data/&lt;exam&gt;/&lt;stage&gt;/&lt;subject&gt;/.
          </p>
          <button
            className="primary bank-full"
            type="submit"
            disabled={!upload || saving}
          >
            <CloudUpload size={18} />
            {saving ? "Saving…" : "Save to Library"}
          </button>
        </form>
      </div>
    </section>
  );
}
