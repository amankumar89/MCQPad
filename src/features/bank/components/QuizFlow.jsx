import { useCallback, useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  CircleMinus,
  CircleX,
  Flag,
  RotateCcw,
} from "lucide-react";
import { format } from "../../../shared/scoring.js";
import {
  MIXED_TOPIC,
  localizedText,
  orderQuestions,
  summarizeAttempt,
} from "../model.js";
import { BankText } from "./BankText.jsx";
import { TimerDisplay, TimerSelector, TimeoutModal, useAttemptTimer } from "../../../shared/AttemptTimer.jsx";
import { isValidTimerMinutes } from "../../../shared/attemptTimer.js";

const FILTERS = ["All", "Correct", "Incorrect", "Marked for Review", "Unattempted"];

export function QuizSetup({
  bank, bankName, selection, onBack, onHome, onStart, language, setLanguage,
  order, setOrder, timerMinutes, setTimerMinutes,
}) {
  const initialSubject = bank.subjects.find((item) =>
    localizedText(item.name, "English") === (selection?.subject || bank.category?.subject),
  ) || bank.subjects[0];
  const [subjectId, setSubjectId] = useState(initialSubject?.id || "");
  const [topicIds, setTopicIds] = useState(() => {
    const selectedTopic = selection?.topic || bank.category?.topic ||
      (bank.category?.subject ? MIXED_TOPIC : "");
    const topics = initialSubject?.topics || [];
    const matching = selection?.topicId
      ? topics.filter((topic) => topic.id === selection.topicId)
      : selectedTopic
        ? topics.filter((topic) => localizedText(topic.name, "English") === selectedTopic)
        : [];
    return matching.length ? matching.map((topic) => topic.id) : topics.map((topic) => topic.id);
  });
  const [error, setError] = useState("");
  const [tried, setTried] = useState(false);
  const timerValid = isValidTimerMinutes(timerMinutes);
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
        <div className="flex items-center gap-2">
          <button className="link" onClick={onHome}>Home</button>
          <button className="link" onClick={onBack}><ChevronLeft size={17} />All banks</button>
        </div>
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
                <BankText value={topic.name} language={language} />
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
        <TimerSelector
          value={timerMinutes}
          onChange={setTimerMinutes}
          showError={tried && !timerValid}
          id="bank-attempt-timer"
        />
        <p className="bank-hint">{questions.length} question{questions.length === 1 ? "" : "s"} selected.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button
          className="primary bank-full"
          type="button"
          onClick={() => {
            if (!questions.length) {
              setTried(true);
              setError("Choose at least one topic to start your quiz.");
              return;
            }
            if (!timerValid) {
              setTried(true);
              return;
            }
            setError("");
            onStart(questions, order, timerMinutes);
          }}
        >
          Start quiz
        </button>
      </section>
    </main>
  );
}

export function Quiz({
  quiz, setQuiz, position, setPosition, onSubmit, onHome, language, timer, setTimer,
}) {
  const updateTimer = useCallback((next) => setTimer(next), [setTimer]);
  const { remainingMs, expired } = useAttemptTimer(timer, updateTimer);
  const submitAttempt = () => {
    updateTimer(null);
    onSubmit();
  };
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
    <>
    <main className="wrap bank-page bank-mode">
      <div className="screen-heading flex items-center justify-between gap-2">
        <h1>Question Bank</h1>
        <div className="flex items-center gap-2">
          <button className="link" onClick={onHome}>Home</button>
          <button className="link" onClick={submitAttempt}>Finish quiz</button>
        </div>
      </div>
      <section className="glass bank-question">
        <div className="bank-question-heading">
          <h2>{label}<span> / {quiz.questions.length}</span></h2>
          <TimerDisplay remainingMs={remainingMs}/>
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
        <BankText value={question?.text} language={language} className="bank-prompt" />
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
              <strong>{option.key}.</strong><BankText value={option.text} language={language} />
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
            : <button className="primary" onClick={submitAttempt}>Submit quiz</button>}
        </div>
      </section>
    </main>
    {expired && <TimeoutModal timer={timer} onTimerChange={updateTimer} onSubmit={submitAttempt}/>}
    </>
  );
}

export function QuizResults({
  quiz, onNewQuiz, onHome, language, historyStatus, historyError, onSaveHistory,
}) {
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
        <div className="flex items-center gap-2">
          <button className="link" onClick={onHome}>Home</button>
          <button className="primary" disabled={historyStatus === "saving"} onClick={onNewQuiz}>
            <RotateCcw size={16} />New quiz
          </button>
        </div>
      </div>
      <section className="glass bank-result">
        {historyStatus === "saving" && <p role="status">Saving to Attempt History…</p>}
        {historyStatus === "saved" && <p role="status">Saved to Attempt History.</p>}
        {historyStatus === "error" && (
          <div className="error" role="alert">
            <p>{historyError}</p>
            <button className="secondary" type="button" onClick={onSaveHistory}>Retry saving to Attempt History</button>
          </div>
        )}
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
                <BankText value={question.text} language={language} />
                <p>Your answer: {row.answer || "Not answered"}{chosen && <> · <BankText value={chosen.text} language={language} /></>}</p>
                {row.expected && expected && (
                  <p>Correct answer: {row.expected}{localizedText(expected.text, language) ? <> · <BankText value={expected.text} language={language} /></> : null}</p>
                )}
                {explanation.trim() && (
                  <div className="bank-explanation"><strong>Explanation</strong><BankText value={question.explanation} language={language} /></div>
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
