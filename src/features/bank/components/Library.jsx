import { useEffect, useState } from "react";
import { BookOpen, CloudUpload } from "lucide-react";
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

const CREATE_NEW = "__create_new__";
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

function prepareUploadBanks(upload, examChoice, stageChoice, selectedSubject) {
  let normalized;
  let exam;
  let stage;
  if (upload.layout === "topic" || upload.layout === "subject") {
    normalized = normalizeBank(upload.content);
    exam = normalized.category?.exam;
    stage = normalized.category?.stage;
  } else {
    exam = examChoice;
    stage = stageChoice;
    if (!exam || !stage)
      throw new Error("Choose an exam and test before saving this bank.");
    const category = { exam, stage };
    if (upload.layout === "questions" || upload.layout === "topics") {
      if (!selectedSubject)
        throw new Error("Choose a subject before saving this bank.");
      category.subject = selectedSubject;
    }
    normalized = normalizeBank(upload.content, category);
  }
  if (!exam || !stage)
    throw new Error("Choose an exam and test before saving this bank.");
  return normalized.subjects.map((subject) => ({
    content: serializeSubjectBank(exam, stage, subject),
  }));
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
  const [uploadSuccess, setUploadSuccess] = useState("");
  const [uploadPreview, setUploadPreview] = useState([]);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [previewRetry, setPreviewRetry] = useState(0);
  const [yearChoice, setYearChoice] = useState("");
  const [saving, setSaving] = useState(false);
  const [examChoice, setExamChoice] = useState("");
  const [stageChoice, setStageChoice] = useState("");
  const [subjectChoice, setSubjectChoice] = useState("");
  const [customSubject, setCustomSubject] = useState("");
  const [browseExam, setBrowseExam] = useState("");
  const [browseStage, setBrowseStage] = useState("");
  const [browseYear, setBrowseYear] = useState("");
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
  const selectedStage = stageChoice;
  const selectedSubject =
    subjectChoice === CREATE_NEW ? customSubject.trim() : subjectChoice;
  const currentYear = new Date().getFullYear();
  const yearOptions = Array.from(
    { length: currentYear - 1999 + 1 },
    (_, index) => String(currentYear + 1 - index),
  );
  const examOptions = EXAM_PRESETS.filter((exam) => exams.includes(exam));
  const stageOptions = EXAM_STAGE_PRESETS[selectedExam] || [];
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
  const bankExam = (bank) =>
    exams.includes(bank.category?.exam) ? bank.category.exam : OTHER_BANKS;
  const browserExams = EXAM_PRESETS.filter((exam) =>
    savedBanks.some((bank) => bankExam(bank) === exam),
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
          id: topic.id,
          name: sectionName(topic),
        }))
        : [],
      );
    const availableTopics = topics.length
      ? topics
      : bank.category?.topic
        ? [{ id: bank.topicId, name: bank.category.topic }]
        : [];
    return availableTopics.map((topic) => ({
      ...topic,
      bank,
    }));
  });
  const containsTree = upload?.layout === "subjects";
  const examsInUse = new Set(
    savedBanks.map((bank) => bank.category?.exam).filter(Boolean),
  );

  useEffect(() => {
    let cancelled = false;
    setUploadPreview([]);
    setPreviewError("");
    if (!upload) {
      setPreviewLoading(false);
      return () => {
        cancelled = true;
      };
    }

    let subjectBanks;
    try {
      subjectBanks = prepareUploadBanks(
        upload,
        examChoice,
        stageChoice,
        selectedSubject,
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
        if (!cancelled) setUploadPreview(paths);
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
  }, [upload, examChoice, stageChoice, selectedSubject, previewRetry]);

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
      }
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

  async function readFile(file) {
    setUpload(null);
    setUploadError("");
    setUploadSuccess("");
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const omittedQuestions = omitWithdrawnQuestions(parsed);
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
      if (layout === "topic") normalizeBank(parsed);
      if (layout === "subject") normalizeBank(parsed);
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
      if (layout === "subjects") {
        normalizeBank(parsed);
        setSubjectChoice("");
      }
      setUpload({ content: parsed, layout, omittedQuestions });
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
    setUploadSuccess("");
    try {
      const subjectBanks = prepareUploadBanks(
        upload,
        selectedExam,
        selectedStage,
        selectedSubject,
      );
      let lastPath;
      for (const bank of subjectBanks) {
        const content = yearChoice
          ? { ...bank.content, year: Number(yearChoice) }
          : bank.content;
        const { path } = await saveBank(content);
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
        lastPath = path;
      }
      if (!lastPath)
        throw new Error("Add at least one topic before saving this bank.");
      await refresh();
      setUploadSuccess("Question bank saved successfully.");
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
                          setBrowseYear("");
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
                        setBrowseYear("");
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
                            setBrowseYear("");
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
                              setBrowseYear("");
                              setBrowseSubject("");
                            }}
                          >
                            {stage}
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                  {browseStage && (
                    <div className="bank-setting">
                      <label htmlFor="saved-bank-year">Filter by year</label>
                      <select
                        id="saved-bank-year"
                        value={browseYear}
                        onChange={(event) => {
                          setBrowseYear(event.target.value);
                          setBrowseSubject("");
                        }}
                      >
                        <option value="">All years</option>
                        {browserYears.map((year) => (
                          <option key={year} value={year}>
                            {year === NO_YEAR ? "No year" : year}
                          </option>
                        ))}
                      </select>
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
                        {browserTopics.map(({ name, topicId, bank }) => (
                          <button
                            className="bank-tag bank-tag-topic"
                            key={`${bank.path || bank.name}:${topicId || name}`}
                            type="button"
                            disabled={loadingSaved}
                            onClick={() =>
                              openSavedBank(bank, {
                                subject: browseSubject,
                                topic: name,
                                topicId,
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
          {upload?.layout === "topic" || upload?.layout === "subject" ? (
            <p className="bank-hint">
              This file's exam, stage and subject determine its saved location.
              All of its topics are stored together.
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
                }}
                options={stageOptions}
                disabled={!selectedExam}
              />
              <CategoryField
                id="upload-subject"
                label="Subject"
                value={subjectChoice}
                onChange={(value) => {
                  setSubjectChoice(value);
                }}
                options={subjectOptions}
                newLabel="Add a new subject"
                customValue={customSubject}
                onCustomChange={setCustomSubject}
                disabled={!selectedStage || containsTree}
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
          {upload?.omittedQuestions > 0 && (
            <p className="bank-hint" role="status">
              {upload.omittedQuestions} question
              {upload.omittedQuestions === 1 ? "" : "s"} marked “Dropped by
              RRB” without an answer will be omitted.
            </p>
          )}
          <label htmlFor="upload-year">Year tag (optional)</label>
          <select
            id="upload-year"
            value={yearChoice}
            onChange={(event) => setYearChoice(event.target.value)}
          >
            <option value="">No year</option>
            {yearOptions.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
          {upload && (
            <>
              <p className="bank-hint">
                Each subject is saved as one file containing all its topics.
                Repeat uploads get numbered filenames.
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
            disabled={!upload || saving || previewLoading || !!previewError}
          >
            <CloudUpload size={18} />
            {saving ? "Saving…" : "Save to Library"}
          </button>
        </form>
      </div>
    </section>
  );
}
