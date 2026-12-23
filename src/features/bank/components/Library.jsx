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

export function Library({ banks, exams, setExams, loading, refresh, loadBank, error }) {
  const [selected, setSelected] = useState("");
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
      const data = await removeExam(name);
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
      const data = await restoreExamList();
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
      const layout = parsed && typeof parsed.exam === "string" &&
        typeof parsed.stage === "string" && parsed.subject && parsed.topic &&
        Array.isArray(parsed.questions)
        ? "topic"
        : Array.isArray(parsed?.questions) ? "questions" : "subjects";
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
      setUploadError(reason instanceof SyntaxError
        ? "This file isn't valid JSON. Please check it and try again."
        : userMessage(reason, "We couldn't open this file. Please choose a UTF-8 JSON file."));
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
        if (!exam || !stage) throw new Error("Choose an exam and test before saving this bank.");
        const category = { exam, stage };
        if (upload.layout === "questions") {
          if (!selectedSubject || !selectedTopic)
            throw new Error("Choose a subject and topic, or select Mixed Questions.");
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
          throw new Error("The topic bank was saved to an unexpected location. Refresh the list before continuing.");
        last = { path, normalized: normalizeBank(bank.content) };
      }
      if (!last) throw new Error("Add at least one topic before saving this bank.");
      await refresh();
      loadBank(last.path, last.normalized);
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
                <option key={bank.path || bank.name} value={bank.path || bank.name}>{bank.name} — {bankPath(bank)}</option>
              ))}
            </select>
            <button
              className="secondary"
              type="button"
              disabled={!selected || loading || !visibleBanks.some((bank) => (bank.path || bank.name) === selected)}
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
          {upload?.layout === "topic" ? (
            <p className="bank-hint">This topic file's exam, stage, subject and topic IDs determine its saved folder.</p>
          ) : <>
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
          </>}
          <label htmlFor="bank-file">JSON file</label>
          <input
            id="bank-file"
            type="file"
            accept=".json,application/json"
            onChange={(event) => readFile(event.target.files?.[0])}
          />
          {upload && (
            <p className="bank-hint">
              {upload.layout === "topic" ? "Ready to save this topic bank." :
                upload.layout === "subjects" ? "Each subject/topic in this file will be saved as its own topic bank." :
                  "Ready to save these questions as one topic bank."}
            </p>
          )}
          {uploadError && <p className="error" role="alert">{uploadError}</p>}
          <p className="bank-hint">Topic files are stored under data/&lt;exam&gt;/&lt;stage&gt;/&lt;subject&gt;/.</p>
          <button className="primary bank-full" type="submit" disabled={!upload || saving}>
            <CloudUpload size={18} />{saving ? "Saving…" : "Save to GitHub"}
          </button>
        </form>
      </div>
    </section>
  );
}

