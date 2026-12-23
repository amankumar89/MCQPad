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
  localizedText,
  normalizeBank,
  orderQuestions,
  summarizeAttempt,
} from "./bankModel.js";

const API = "/.netlify/functions/banks";
const FILTERS = ["All", "Correct", "Incorrect", "Marked for Review", "Unattempted"];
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

function Library({ banks, loading, refresh, loadBank, error }) {
  const [selected, setSelected] = useState("");
  const [fileName, setFileName] = useState("");
  const [upload, setUpload] = useState(null);
  const [uploadError, setUploadError] = useState("");
  const [saving, setSaving] = useState(false);

  async function readFile(file) {
    setUpload(null);
    setUploadError("");
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const bank = normalizeBank(parsed);
      setFileName(file.name.replace(/\.json$/i, ""));
      setUpload({ content: parsed, bank });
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
      await readResponse(
        await fetch(API, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ name: fileName.trim(), content: upload.content }),
        }),
      );
      await refresh();
      loadBank(fileName.trim(), upload.bank);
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
          <div className="bank-saved-row">
            <select
              aria-label="Saved question banks"
              value={selected}
              onChange={(event) => setSelected(event.target.value)}
              disabled={loading || !banks.length}
            >
              <option value="">Select a saved bank</option>
              {banks.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <button
              className="secondary"
              type="button"
              disabled={!selected || loading}
              onClick={() => loadBank(selected)}
            >
              Load bank
            </button>
          </div>
          <button className="link bank-refresh" type="button" onClick={refresh} disabled={loading}>
            {loading ? "Loading banks…" : "Refresh list"}
          </button>
          {error && <p className="error" role="alert">{error}</p>}
          {!loading && !banks.length && !error && (
            <p className="bank-hint">No question banks yet. Upload a JSON file to add your first one.</p>
          )}
        </section>
        <form className="bank-upload" onSubmit={saveUpload}>
          <h3>Upload a JSON bank</h3>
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
              Ready to save. Found {upload.bank.subjects.length} subject{upload.bank.subjects.length === 1 ? "" : "s"}.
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

function Setup({ bank, bankName, onBack, onStart, language, setLanguage, order, setOrder }) {
  const [subjectId, setSubjectId] = useState(bank.subjects[0]?.id || "");
  const [topicIds, setTopicIds] = useState(() =>
    bank.subjects[0]?.topics.map((topic) => topic.id) || [],
  );
  const [error, setError] = useState("");
  const subject = bank.subjects.find((item) => item.id === subjectId);
  const questions = subject?.topics
    .filter((topic) => topicIds.includes(topic.id))
    .flatMap((topic) => topic.questions) || [];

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
      if (!Array.isArray(data.banks))
        throw new Error("We couldn't read the saved question banks. Please refresh and try again.");
      setBanks(data.banks);
    } catch (reason) {
      setError(userMessage(reason, "We couldn't load saved question banks."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { refresh(); }, []);

  async function loadBank(name, alreadyNormalized) {
    setError("");
    try {
      const bank = alreadyNormalized
        ? alreadyNormalized
        : normalizeBank((await readResponse(await fetch(`${API}?action=load&name=${encodeURIComponent(name)}`))).bank);
      setActive({ name, bank });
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
          <Library banks={banks} loading={loading} refresh={refresh} loadBank={loadBank} error={error} />
        </main>
      )}
      {stage === "setup" && active && (
        <Setup
          bank={active.bank}
          bankName={active.name}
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
