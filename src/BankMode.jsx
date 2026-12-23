import React, { useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleMinus,
  CircleX,
  CloudUpload,
  Flag,
  RotateCcw,
} from "lucide-react";
import { format } from "./model.js";
import {
  EXAM_PRESETS,
  MIXED_TOPIC,
  STAGE_PRESETS,
  SUBJECT_PRESETS,
  localizedText,
  normalizeBank,
  orderQuestions,
  summarizeAttempt,
} from "./bankModel.js";

const API = "/.netlify/functions/banks";
const FILTERS = ["All", "Correct", "Incorrect", "Marked for Review", "Unattempted"];
const CREATE_NEW = "__create_new__";
const OTHER_BANKS = "Other saved banks";
const STORAGE_UNAVAILABLE =
  "Question Bank storage isn't available right now. Please try again later or contact the site administrator.";

function userMessage(reason, fallback) {
  if (reason instanceof TypeError)
    return `${fallback} Check your connection and try again.`;
  return reason instanceof Error ? reason.message : fallback;
}

async function readResponse(response) {
  let data;
  try {
    data = await response.json();
  } catch {
    throw new Error(STORAGE_UNAVAILABLE);
  }
  if (!response.ok)
    throw new Error(data.error || "We couldn't complete that request. Please try again.");
  return data;
}

function Text({ value, language, className = "" }) {
  const text = localizedText(value, language);
  if (!text || !text.trim()) return null;
  return <span className={`bank-text ${className}`}>{text}</span>;
}

function unique(values) {
  return [...new Set(values.filter((value) => typeof value === "string" && value.trim()))]
    .sort((a, b) => a.localeCompare(b));
}

function bankSubjects(bank) {
  return Array.isArray(bank?.subjects) ? bank.subjects : [];
}

function sectionName(value) {
  return typeof value === "string"
    ? value
    : localizedText(value?.name ?? value?.subject ?? value?.topic, "English");
}

function bankPath(bank) {
  const parts = [bank.category?.exam, bank.category?.stage];
  if (bank.category?.subject) parts.push(bank.category.subject);
  else if (bankSubjects(bank).length === 1)
    parts.push(sectionName(bankSubjects(bank)[0]));
  if (bank.category?.topic) parts.push(bank.category.topic);
  else {
    const topics = bankSubjects(bank).flatMap((subject) =>
      Array.isArray(subject?.topics) ? subject.topics.map(sectionName) : [],
    );
    if (topics.length === 1) parts.push(topics[0]);
  }
  return parts.filter(Boolean).join(" › ") || "Uncategorized bank";
}

function CategoryField({ id, label, value, onChange, options, newLabel, customValue, onCustomChange, disabled }) {
  return (
    <div className="bank-setting">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} disabled={disabled}>
        <option value="">Choose {label.toLowerCase()}</option>
        {options.map((option) => <option key={option} value={option}>{option}</option>)}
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

function Library({ banks, exams, setExams, loading, refresh, loadBank, error }) {
  const [selected, setSelected] = useState("");
  const [fileName, setFileName] = useState("");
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
  const [browseTopic, setBrowseTopic] = useState("");
  const [deleteCandidate, setDeleteCandidate] = useState("");
  const [deletingExam, setDeletingExam] = useState("");
  const [examError, setExamError] = useState("");

  const savedBanks = banks.map((bank) =>
    typeof bank === "string" ? { name: bank, category: null, subjects: [] } : bank,
  );
  const selectedExam = examChoice;
  const selectedStage = stageChoice === CREATE_NEW ? customStage.trim() : stageChoice;
  const selectedSubject = subjectChoice === CREATE_NEW ? customSubject.trim() : subjectChoice;
  const selectedTopic = topicChoice === CREATE_NEW ? customTopic.trim() : topicChoice;
  const examOptions = exams;
  const stageOptions = unique([
    ...STAGE_PRESETS,
    ...savedBanks.filter((bank) => bank.category?.exam === selectedExam).map((bank) => bank.category?.stage),
  ]);
  const subjectOptions = unique([
    ...SUBJECT_PRESETS,
    ...savedBanks
      .filter((bank) => bank.category?.exam === selectedExam && bank.category?.stage === selectedStage)
      .flatMap((bank) => [
        bank.category?.subject,
        ...bankSubjects(bank).map(sectionName),
      ]),
  ]);
  const topicOptions = unique([
    MIXED_TOPIC,
    ...savedBanks
      .filter((bank) => bank.category?.exam === selectedExam && bank.category?.stage === selectedStage)
      .flatMap((bank) => {
        const categoryTopic = bank.category?.topic;
        const nestedTopics = bankSubjects(bank)
          .filter((subject) =>
            !selectedSubject ||
            bank.category?.subject === selectedSubject ||
            sectionName(subject) === selectedSubject,
          )
          .flatMap((subject) => Array.isArray(subject?.topics)
            ? subject.topics.map(sectionName)
            : []);
        return [categoryTopic, ...nestedTopics];
      }),
  ]);

  const bankExam = (bank) => exams.includes(bank.category?.exam) ? bank.category.exam : OTHER_BANKS;
  const browserExams = [
    ...exams,
    ...(savedBanks.some((bank) => !exams.includes(bank.category?.exam)) ? [OTHER_BANKS] : []),
  ];
  const browserStages = unique(savedBanks
    .filter((bank) => !browseExam || bankExam(bank) === browseExam)
    .map((bank) => bank.category?.stage || "Other"));
  const browserSubjects = unique(savedBanks
    .filter((bank) =>
      (!browseExam || bankExam(bank) === browseExam) &&
      (!browseStage || (bank.category?.stage || "Other") === browseStage),
    )
    .flatMap((bank) => [
      bank.category?.subject,
      ...bankSubjects(bank).map(sectionName),
    ]));
  const browserTopics = unique(savedBanks
    .filter((bank) =>
      (!browseExam || bankExam(bank) === browseExam) &&
      (!browseStage || (bank.category?.stage || "Other") === browseStage) &&
      (!browseSubject ||
        bank.category?.subject === browseSubject ||
        bankSubjects(bank).some((subject) =>
          sectionName(subject) === browseSubject,
        )),
    )
    .flatMap((bank) => [
      bank.category?.topic || (bank.category?.subject ? MIXED_TOPIC : ""),
      ...bankSubjects(bank)
        .filter((subject) =>
          !browseSubject ||
          bank.category?.subject === browseSubject ||
          sectionName(subject) === browseSubject,
        )
        .flatMap((subject) => Array.isArray(subject?.topics)
          ? subject.topics.map(sectionName)
          : []),
    ]));
  const visibleBanks = savedBanks.filter((bank) => {
    if (browseExam && bankExam(bank) !== browseExam) return false;
    if (browseStage && (bank.category?.stage || "Other") !== browseStage) return false;
    if (browseSubject &&
      bank.category?.subject !== browseSubject &&
      !bankSubjects(bank).some((subject) =>
        sectionName(subject) === browseSubject,
      )) return false;
    if (browseTopic) {
      const hasCategoryTopic = bank.category?.topic === browseTopic;
      const hasNestedTopic = bankSubjects(bank).some((subject) =>
        (!browseSubject || bank.category?.subject === browseSubject ||
          sectionName(subject) === browseSubject) &&
        (browseTopic === MIXED_TOPIC && !subject?.topics?.length ||
          subject?.topics?.some((topic) =>
            sectionName(topic) === browseTopic,
          )),
      );
      if (!hasCategoryTopic && !hasNestedTopic) return false;
    }
    return true;
  });
  const containsTree = upload?.layout === "subjects";
  const examsInUse = new Set(savedBanks.map((bank) => bank.category?.exam).filter(Boolean));

  async function deleteExam(name) {
    if (deleteCandidate !== name) {
      setDeleteCandidate(name);
      setExamError("");
      return;
    }
    setDeletingExam(name);
    setExamError("");
    try {
      const data = await readResponse(await fetch(
        `${API}?action=exam&name=${encodeURIComponent(name)}`,
        { method: "DELETE" },
      ));
      if (!Array.isArray(data.exams))
        throw new Error("The shared exam list didn't update. Please refresh and try again.");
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
        setBrowseTopic("");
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
      const data = await readResponse(await fetch(`${API}?action=restore-exams`, { method: "POST" }));
      if (!Array.isArray(data.exams))
        throw new Error("The default exam list couldn't be restored. Please refresh and try again.");
      setExams(data.exams);
      await refresh();
    } catch (reason) {
      setExamError(userMessage(reason, "We couldn't restore the default exam list."));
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
      const layout = Array.isArray(parsed?.questions) ? "questions" : "subjects";
      if (layout === "questions" && parsed.questions.length === 0)
        throw new Error("Add at least one question to this file.");
      if (layout === "subjects") {
        normalizeBank(parsed);
        setSubjectChoice("");
        setTopicChoice("");
      }
      setFileName(file.name.replace(/\.json$/i, ""));
      setUpload({ content: parsed, layout });
    } catch (reason) {
      setUploadError(reason instanceof SyntaxError
        ? "This file isn't valid JSON. Please check it and try again."
        : userMessage(reason, "We couldn't open this file. Please choose a UTF-8 JSON file."));
    }
  }

  async function saveUpload(event) {
    event.preventDefault();
    if (!upload || !fileName.trim()) return;
    setSaving(true);
    setUploadError("");
    try {
      const exam = selectedExam;
      const stage = selectedStage;
      if (!exam || !stage) throw new Error("Choose an exam and test before saving this bank.");
      const category = { exam, stage };
      if (upload.layout === "questions") {
        if (!selectedSubject || !selectedTopic)
          throw new Error("Choose a subject and topic, or select Mixed Questions.");
        category.subject = selectedSubject;
        if (selectedTopic !== MIXED_TOPIC) category.topic = selectedTopic;
      }
      const bank = normalizeBank(upload.content, category);
      const content = { category: bank.category, subjects: bank.subjects };
      await readResponse(
        await fetch(API, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: fileName.trim(), content }),
        }),
      );
      await refresh();
      loadBank(fileName.trim(), bank);
    } catch (reason) {
      setUploadError(userMessage(reason, "We couldn't save this question bank."));
    } finally {
      setSaving(false);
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
          <div className="bank-browser-filters">
            <select aria-label="Filter by exam" value={browseExam} onChange={(event) => {
              setBrowseExam(event.target.value);
              setBrowseStage("");
              setBrowseSubject("");
              setBrowseTopic("");
              setSelected("");
            }}>
              <option value="">All exams</option>
              {browserExams.map((value) => <option key={value}>{value}</option>)}
            </select>
            <select aria-label="Filter by test" value={browseStage} disabled={!browseExam} onChange={(event) => {
              setBrowseStage(event.target.value);
              setBrowseSubject("");
              setBrowseTopic("");
              setSelected("");
            }}>
              <option value="">All tests</option>
              {browserStages.map((value) => <option key={value}>{value}</option>)}
            </select>
            <select aria-label="Filter by subject" value={browseSubject} disabled={!browseStage} onChange={(event) => {
              setBrowseSubject(event.target.value);
              setBrowseTopic("");
              setSelected("");
            }}>
              <option value="">All subjects</option>
              {browserSubjects.map((value) => <option key={value}>{value}</option>)}
            </select>
            <select aria-label="Filter by topic" value={browseTopic} disabled={!browseSubject} onChange={(event) => {
              setBrowseTopic(event.target.value);
              setSelected("");
            }}>
              <option value="">All topics</option>
              {browserTopics.map((value) => <option key={value}>{value}</option>)}
            </select>
          </div>
          <div className="bank-saved-row">
            <select
              aria-label="Saved question banks"
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
              disabled={loading || !visibleBanks.length}
            >
              <option value="">Select a saved bank</option>
              {visibleBanks.map((bank) => (
                <option key={bank.name} value={bank.name}>{bank.name} — {bankPath(bank)}</option>
              ))}
            </select>
            <button
              className="secondary"
              type="button"
              disabled={!selected || loading || !visibleBanks.some((bank) => bank.name === selected)}
              onClick={() => loadBank(selected, undefined, { subject: browseSubject, topic: browseTopic })}
            >
              Load bank
            </button>
          </div>
          <button className="link bank-refresh" type="button" onClick={refresh} disabled={loading}>
            {loading ? "Loading banks…" : "Refresh list"}
          </button>
          {error && <p className="error" role="alert">{error}</p>}
          {!loading && !visibleBanks.length && !error && (
            <p className="bank-hint">No banks match these sections yet. Upload questions for this section to create one.</p>
          )}
        </section>
        <form className="bank-upload" onSubmit={saveUpload}>
          <h3>Upload a JSON bank</h3>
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
            <p className="bank-hint">An exam can only be removed when no saved question bank uses it.</p>
            {!exams.length && <p className="bank-hint">No exams are available. Restore the default list to upload new banks.</p>}
            {exams.length !== EXAM_PRESETS.length && (
              <button className="link" type="button" disabled={!!deletingExam} onClick={restoreExams}>
                {deletingExam === "restore" ? "Restoring…" : "Restore default exams"}
              </button>
            )}
            <ul>
              {exams.map((exam) => {
                const inUse = examsInUse.has(exam);
                const confirming = deleteCandidate === exam;
                return (
                  <li key={exam}>
                    <span>{exam} — {inUse ? "has saved banks" : "no saved banks"}</span>
                    {confirming ? (
                      <div className="bank-delete-actions">
                        <button className="link" type="button" onClick={() => setDeleteCandidate("")}>Cancel</button>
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
            {examError && <p className="error" role="alert">{examError}</p>}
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
            <p className="bank-hint">This file already has its own subjects and topics. They will be kept as they are.</p>
          )}
          <label htmlFor="bank-file">JSON file</label>
          <input
            id="bank-file"
            type="file"
            accept=".json,application/json"
            onChange={(event) => readFile(event.target.files?.[0])}
          />
          <label htmlFor="bank-name">Bank name</label>
          <input
            id="bank-name"
            type="text"
            maxLength={80}
            value={fileName}
            onChange={(event) => setFileName(event.target.value)}
            placeholder="e.g. Biology revision"
          />
          {upload && (
            <p className="bank-hint">
              {upload.layout === "subjects" ? "Ready to save this structured bank." : "Ready to save these questions."}
            </p>
          )}
          {uploadError && <p className="error" role="alert">{uploadError}</p>}
          <button className="primary bank-full" type="submit" disabled={!upload || !fileName.trim() || saving}>
            <CloudUpload size={18} />{saving ? "Saving…" : "Save to GitHub"}
          </button>
        </form>
      </div>
    </section>
  );
}

function Setup({ bank, bankName, selection, onBack, onStart, language, setLanguage, order, setOrder }) {
  const initialSubject = bank.subjects.find((item) =>
    localizedText(item.name, "English") === (selection?.subject || bank.category?.subject),
  ) || bank.subjects[0];
  const [subjectId, setSubjectId] = useState(initialSubject?.id || "");
  const [topicIds, setTopicIds] = useState(() => {
    const selectedTopic = selection?.topic || bank.category?.topic ||
      (bank.category?.subject ? MIXED_TOPIC : "");
    const topics = initialSubject?.topics || [];
    const matching = selectedTopic
      ? topics.filter((topic) => localizedText(topic.name, "English") === selectedTopic)
      : [];
    return matching.length ? matching.map((topic) => topic.id) : topics.map((topic) => topic.id);
  });
  const [error, setError] = useState("");
  const subject = bank.subjects.find((item) => item.id === subjectId);
  const questions = subject?.topics
    .filter((topic) => topicIds.includes(topic.id))
    .flatMap((topic) => topic.questions) || [];
  const categoryPath = [
    bank.category?.exam,
    bank.category?.stage,
    bank.category?.subject,
    bank.category?.topic || (bank.category?.subject ? MIXED_TOPIC : ""),
  ].filter(Boolean);

  function chooseSubject(id) {
    const next = bank.subjects.find((item) => item.id === id);
    setSubjectId(id);
    setTopicIds(next?.topics.map((topic) => topic.id) || []);
  }

  function toggleTopic(id) {
    setTopicIds((current) =>
      current.includes(id) ? current.filter((topicId) => topicId !== id) : [...current, id],
    );
  }

  return (
    <main className="wrap bank-page bank-mode">
      <div className="screen-heading flex items-center justify-between gap-2">
        <h1>Set up your quiz</h1>
        <button className="link" onClick={onBack}><ChevronLeft size={17} />All banks</button>
      </div>
      <section className="glass bank-settings">
        <p className="bank-current">Bank: <strong>{bankName}</strong></p>
        {categoryPath.length > 0 && <p className="bank-hint">{categoryPath.join(" › ")}</p>}
        <div className="bank-setting">
          <label htmlFor="bank-subject">Subject</label>
          <select id="bank-subject" value={subjectId} onChange={(event) => chooseSubject(event.target.value)}>
            {bank.subjects.map((item) => (
              <option key={item.id} value={item.id}>{localizedText(item.name, language).replace("\n", " · ")}</option>
            ))}
          </select>
        </div>
        <fieldset className="bank-setting bank-topics">
          <legend>Topics</legend>
          <div className="bank-topic-list">
            {subject?.topics.map((topic) => (
              <label className="bank-topic" key={topic.id}>
                <input
                  type="checkbox"
                  checked={topicIds.includes(topic.id)}
                  onChange={() => toggleTopic(topic.id)}
                />
                <Text value={topic.name} language={language} />
              </label>
            ))}
          </div>
        </fieldset>
        <div className="bank-setting">
          <label htmlFor="bank-language">Display language</label>
          <select id="bank-language" value={language} onChange={(event) => setLanguage(event.target.value)}>
            <option>English</option><option>Hindi</option><option>Both</option>
          </select>
        </div>
        <div className="bank-setting">
          <label htmlFor="bank-order">Question order</label>
          <select id="bank-order" value={order} onChange={(event) => setOrder(event.target.value)}>
            <option>Sequential</option><option>Random</option>
          </select>
        </div>
        <p className="bank-hint">{questions.length} question{questions.length === 1 ? "" : "s"} selected.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button
          className="primary bank-full"
          type="button"
          onClick={() => {
            if (!questions.length) {
              setError("Choose at least one topic to start your quiz.");
              return;
            }
            setError("");
            onStart(questions, order);
          }}
        >
          Start quiz
        </button>
      </section>
    </main>
  );
}

function Quiz({ quiz, setQuiz, position, setPosition, onSubmit, language }) {
  const question = quiz.questions[position - 1];
  const answer = quiz.answers[position];
  const flagged = !!quiz.flags[position];
  const label = question?.label || `Question ${position}`;
  const options = Array.isArray(question?.options)
    ? question.options.filter((option) =>
      option && typeof option.key === "string" && option.key.trim() &&
      localizedText(option.text, language).trim(),
    )
    : [];
  return (
    <main className="wrap bank-page bank-mode">
      <div className="screen-heading flex items-center justify-between gap-2">
        <h1>Question Bank</h1>
        <button className="link" onClick={onSubmit}>Finish quiz</button>
      </div>
      <section className="glass bank-question">
        <div className="bank-question-heading">
          <h2>{label}<span> / {quiz.questions.length}</span></h2>
          <button className="review-btn" aria-pressed={flagged} onClick={() => setQuiz((current) => {
            const flags = { ...current.flags };
            if (flags[position]) delete flags[position];
            else flags[position] = true;
            return { ...current, flags };
          })}>
            <Flag size={16} fill={flagged ? "currentColor" : "none"} />
            {flagged ? "Marked for review" : "Mark for review"}
          </button>
        </div>
        <Text value={question?.text} language={language} className="bank-prompt" />
        <div className="bank-options" role="group" aria-label={`Answers for ${label}`}>
          {options.map((option) => (
            <button
              className={`option bank-option${answer === option.key ? " bank-option-selected" : ""}`}
              aria-pressed={answer === option.key}
              key={option.key}
              onClick={() => setQuiz((current) => ({
                ...current,
                answers: { ...current.answers, [position]: option.key },
              }))}
            >
              <strong>{option.key}.</strong><Text value={option.text} language={language} />
              {answer === option.key && <Check size={17} className="bank-check" />}
            </button>
          ))}
        </div>
        <div className="bank-quiz-actions">
          <button className="secondary" disabled={position === 1} onClick={() => setPosition(position - 1)}>
            <ChevronLeft size={17} />Previous
          </button>
          <span>{Object.keys(quiz.answers).length} answered · {Object.keys(quiz.flags).length} marked</span>
          {position < quiz.questions.length
            ? <button className="secondary" onClick={() => setPosition(position + 1)}>Next<ChevronRight size={17} /></button>
            : <button className="primary" onClick={onSubmit}>Submit quiz</button>}
        </div>
      </section>
    </main>
  );
}

function Results({ quiz, onNewQuiz, language }) {
  const result = useMemo(
    () => summarizeAttempt(quiz.questions, quiz.answers, quiz.flags),
    [quiz],
  );
  const [filter, setFilter] = useState("All");
  const counts = {
    All: result.count,
    Correct: result.correct,
    Incorrect: result.incorrect,
    "Marked for Review": result.markedForReview,
    Unattempted: result.unattempted,
  };
  const rows = result.rows.filter((row) =>
    filter === "All" ||
    (filter === "Marked for Review" ? row.flagged :
      filter === "Unattempted" ? row.status === "Skipped" : row.status === filter),
  );
  const statusIcon = { Correct: CircleCheck, Incorrect: CircleX, Skipped: CircleMinus };
  const statusClass = { Correct: "green", Incorrect: "red", Skipped: "muted" };

  return (
    <main className="wrap bank-page bank-mode">
      <div className="screen-heading flex items-center justify-between gap-2">
        <h1>Quiz results</h1>
        <button className="primary" onClick={onNewQuiz}><RotateCcw size={16} />New quiz</button>
      </div>
      <section className="glass bank-result">
        <div className="bank-score">
          <div><span>Final score</span><strong>{format(result.score)} <small>/ {format(result.total)}</small></strong></div>
          <div><span>Percentage</span><b>{format(result.percentage)}%</b></div>
          <div><span>Accuracy</span><b>{result.accuracy === null ? "—" : `${format(result.accuracy)}%`}</b></div>
        </div>
        <div className="bank-result-counts">
          <span className="green"><CircleCheck size={17} />{result.correct} correct</span>
          <span className="red"><CircleX size={17} />{result.incorrect} incorrect</span>
          <span><CircleMinus size={17} />{result.unattempted} unattempted</span>
          <span className="amber"><Flag size={16} />{result.markedForReview} marked for review</span>
        </div>
      </section>
      <section className="glass bank-summary" aria-label="Question summary">
        <h2>Review answers</h2>
        <div className="filters flex flex-wrap gap-2" role="group" aria-label="Filter questions">
          {FILTERS.map((item) => (
            <button key={item} aria-pressed={filter === item} onClick={() => setFilter(item)}>
              {item} ({counts[item]})
            </button>
          ))}
        </div>
        <div className="bank-review-list">
          {rows.map((row) => {
            const Icon = statusIcon[row.status];
            const question = row.question || {};
            const options = Array.isArray(question.options) ? question.options : [];
            const expected = options.find((option) => option?.key === row.expected);
            const chosen = options.find((option) => option?.key === row.answer);
            const explanation = localizedText(question.explanation, language);
            return (
              <article className="bank-review-row" key={`${row.q}-${question.id || row.q}`}>
                <div className="bank-review-heading">
                  <h3>{question.label || `Question ${row.q}`}</h3>
                  <span className={statusClass[row.status]}><Icon size={16} />{row.status === "Skipped" ? "Unattempted" : row.status}</span>
                  {row.flagged && <span className="amber"><Flag size={15} />For review</span>}
                </div>
                <Text value={question.text} language={language} />
                <p>Your answer: {row.answer || "Not answered"}{chosen && <> · <Text value={chosen.text} language={language} /></>}</p>
                {row.expected && expected && (
                  <p>Correct answer: {row.expected}{localizedText(expected.text, language) ? <> · <Text value={expected.text} language={language} /></> : null}</p>
                )}
                {explanation.trim() && (
                  <div className="bank-explanation"><strong>Explanation</strong><Text value={question.explanation} language={language} /></div>
                )}
              </article>
            );
          })}
          {!rows.length && <p>No questions match this filter.</p>}
        </div>
      </section>
    </main>
  );
}

export function BankMode({ onBack }) {
  const [banks, setBanks] = useState([]);
  const [exams, setExams] = useState(EXAM_PRESETS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [active, setActive] = useState(null);
  const [language, setLanguage] = useState("English");
  const [order, setOrder] = useState("Sequential");
  const [stage, setStage] = useState("library");
  const [quiz, setQuiz] = useState(null);
  const [position, setPosition] = useState(1);

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const data = await readResponse(await fetch(`${API}?action=list`));
      if (!Array.isArray(data.banks) || !Array.isArray(data.exams))
        throw new Error("We couldn't read the saved question banks. Please refresh and try again.");
      setBanks(data.banks);
      setExams(data.exams);
    } catch (reason) {
      setError(userMessage(reason, "We couldn't load saved question banks."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  async function loadBank(name, alreadyNormalized, selection = null) {
    setError("");
    try {
      const bank = alreadyNormalized
        ? alreadyNormalized
        : normalizeBank((await readResponse(await fetch(`${API}?action=load&name=${encodeURIComponent(name)}`))).bank);
      setActive({ name, bank, selection });
      setStage("setup");
    } catch (reason) {
      setError(userMessage(reason, "We couldn't open that question bank. Refresh the list and try again."));
    }
  }

  function startQuiz(questions, questionOrder) {
    setQuiz({
      questions: orderQuestions(questions, questionOrder),
      answers: {},
      flags: {},
    });
    setPosition(1);
    setStage("quiz");
  }

  function backToLibrary() {
    setActive(null);
    setQuiz(null);
    setStage("library");
    refresh();
  }

  return (
    <div className="bank-mode">
      {stage === "library" && (
        <main className="wrap bank-page">
          <div className="screen-heading flex items-center justify-between gap-2">
            <h1>Question Bank</h1>
            <button className="link" onClick={onBack}>Back to practice</button>
          </div>
          <Library banks={banks} exams={exams} setExams={setExams} loading={loading}
            refresh={refresh} loadBank={loadBank} error={error} />
        </main>
      )}
      {stage === "setup" && active && (
        <Setup
          bank={active.bank}
          bankName={active.name}
          selection={active.selection}
          onBack={backToLibrary}
          onStart={startQuiz}
          language={language}
          setLanguage={setLanguage}
          order={order}
          setOrder={setOrder}
        />
      )}
      {stage === "quiz" && quiz && (
        <Quiz
          quiz={quiz}
          setQuiz={setQuiz}
          position={position}
          setPosition={setPosition}
          onSubmit={() => setStage("results")}
          language={language}
        />
      )}
      {stage === "results" && quiz && (
        <Results quiz={quiz} language={language} onNewQuiz={() => {
          setStage("setup");
          setQuiz(null);
        }} />
      )}
    </div>
  );
}
