import {useEffect, useRef, useState} from "react";
import {Check, ChevronLeft, ChevronRight, Flag, RotateCcw} from "lucide-react";
import {format} from "../../shared/scoring.js";
import {BankText} from "./components/BankText.jsx";
import {
  localizedText,
  findMatchingBankSummaries,
  normalizeBank,
  orderQuestions,
  summarizeAttempt,
} from "./model.js";
import {listBanks, loadBank, userMessage} from "./services/banksApi.js";
import {attemptError, createBankAttempt} from "../practice/services/attemptsApi.js";
import { TailwindElement } from '../../shared/styles/tailwindComponents.js'

export function BankPractice({
  onBack,
  initialSavedAttempt = null,
  practiceSelection = null,
  embedded = false,
  initialLanguage = "English",
  initialOrder = "Sequential",
}) {
  const Page = embedded ? "section" : "main";
  const pageClass = embedded
    ? "bank-page bank-mode bank-practice-embedded"
    : "wrap bank-page";
  const [banks, setBanks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [active, setActive] = useState(null);
  const [language, setLanguage] = useState(initialSavedAttempt?.language || initialLanguage);
  const [order, setOrder] = useState(initialOrder);
  const [subjectId, setSubjectId] = useState("");
  const [quiz, setQuiz] = useState(initialSavedAttempt?.quiz || null);
  const [position, setPosition] = useState(1);
  const [page, setPage] = useState(initialSavedAttempt ? "results" : "library");
  const [historyStatus, setHistoryStatus] = useState(initialSavedAttempt ? "saved" : "");
  const [historyError, setHistoryError] = useState("");
  const autoOpenedSelection = useRef("");

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const data = await listBanks();
      if (!Array.isArray(data.banks))
        throw new Error("We couldn't read the saved question banks.");
      setBanks(data.banks);
    } catch (reason) {
      setError(userMessage(reason, "We couldn't load saved question banks."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(()=>{void refresh()}, []);

  useEffect(()=>{
    if (initialSavedAttempt || !practiceSelection || loading) return;
    const key = `${practiceSelection.subjectName || ""}:${(practiceSelection.topicNames || []).join("|")}`;
    if (autoOpenedSelection.current === key) return;
    const matches = findMatchingBankSummaries(banks, practiceSelection);
    if (!matches.length) {
      autoOpenedSelection.current = key;
      setError(`No saved questions were found for ${practiceSelection.subjectName}.`);
      return;
    }
    autoOpenedSelection.current = key;
    void chooseBank(matches[0], practiceSelection);
  }, [banks, loading, practiceSelection, initialSavedAttempt]);

  async function chooseBank(item, selection = null) {
    setError("");
    try {
      let bank;
      if (item.path) {
        bank = normalizeBank((await loadBank(item.path)).bank);
      } else {
        bank = normalizeBank(item);
      }
      setActive({bank, name:item.name || item.category?.subject || item.path});
      const subjectNameKey = (value) => localizedText(value, "English").trim().toLocaleLowerCase();
      const desiredSubject = selection?.subjectName;
      const firstSubject = desiredSubject
        ? bank.subjects.find((item) =>
          subjectNameKey(item.name) === String(desiredSubject).trim().toLocaleLowerCase()
        ) || bank.subjects[0]
        : bank.subjects[0];
      setSubjectId(firstSubject?.id || "");
      const desiredTopics = Array.isArray(selection?.topicNames)
        ? selection.topicNames.map((topic) => String(topic).trim().toLocaleLowerCase())
        : [];
      const matchingTopics = desiredTopics.length
        ? firstSubject?.topics.filter((topic) =>
          desiredTopics.includes(subjectNameKey(topic.name))
        ) || []
        : [];
      if (desiredTopics.length && !matchingTopics.length)
        throw new Error(`No saved questions were found for ${selection.topicNames.join(", ")}.`);
      if (matchingTopics.length)
        startQuiz(matchingTopics.flatMap((topic) => topic.questions));
      else
        setPage("setup");
    } catch (reason) {
      setError(userMessage(reason, "We couldn't open that question bank."));
    }
  }

  const subject = active?.bank.subjects.find((item)=>item.id === subjectId);
  const currentQuestion = quiz?.questions[position - 1];

  function startQuiz(questions) {
    if (!questions?.length) {
      setError("No questions are available for this topic yet.");
      return;
    }
    setError("");
    setQuiz({questions:orderQuestions(questions, order), answers:{}, flags:{}});
    setPosition(1);
    setHistoryStatus("");
    setHistoryError("");
    setPage("quiz");
  }

  async function finishQuiz() {
    if (!quiz) return;
    setPage("results");
    setHistoryStatus("saving");
    setHistoryError("");
    try {
      await createBankAttempt({
        title:active?.name || initialSavedAttempt?.title || "Practice",
        language,
        quiz,
      });
      setHistoryStatus("saved");
    } catch (reason) {
      setHistoryStatus("error");
      setHistoryError(attemptError(reason, "We couldn't save this quiz to Attempt History."));
    }
  }

  function backToLibrary() {
    setActive(null);
    setQuiz(null);
    setPage("library");
    void refresh();
  }

  if (page === "library") {
    if (embedded) {
      return (
        <section className="bank-practice-embedded" aria-live="polite">
          <h2>{loading ? "Opening questions…" : "Question bank"}</h2>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="secondary" type="button" onClick={onBack}>Back to topics</button>
        </section>
      );
    }
    return (
      <main className="wrap bank-page">
        <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
          <h1>Practice</h1>
          <button className="link" onClick={onBack}>Home</button>
        </TailwindElement>
        {error && <p className="error" role="alert">{error}</p>}
        <section className="glass bank-card">
          <div className="bank-heading">
            <div>
              <h2>Choose a question bank</h2>
              <p>Select a saved bank to choose subjects and topics.</p>
            </div>
            <button className="link bank-refresh" type="button" onClick={refresh} disabled={loading}>
              {loading ? "Loading…" : "Refresh"}
            </button>
          </div>
          {loading ? <p role="status">Loading saved question banks…</p> :
            banks.length ? <div className="bank-browser-tags" aria-label="Saved question banks">
              {banks.map((item)=>(
                <button className="bank-tag bank-tag-subject" type="button"
                  key={item.path || item.name} onClick={()=>chooseBank(item)}>
                  <strong>{item.name || item.category?.subject || item.path}</strong>
                  {item.category && <small>{[
                    item.category.exam, item.category.stage, item.category.subject,
                    Number.isInteger(item.year) ? item.year : null,
                  ].filter(Boolean).join(" · ")}</small>}
                </button>
              ))}
            </div> : !error && <p className="bank-hint">No saved question banks are available.</p>}
        </section>
      </main>
    );
  }

  if (page === "setup" && active) {
    return (
      <Page className={pageClass}>
        <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
          <h1>Practice setup</h1>
          <button className="link" onClick={onBack}>{embedded ? "Topics" : "Home"}</button>
        </TailwindElement>
        <section className="glass bank-settings">
          <p className="bank-current">Bank: <strong>{active.name}</strong></p>
          <div className="bank-setting">
            <label htmlFor="practice-subject">Subject</label>
            <select id="practice-subject" value={subjectId} onChange={(event)=>{
              setSubjectId(event.target.value);
            }}>
              {active.bank.subjects.map((item)=><option key={item.id} value={item.id}>
                {localizedText(item.name, language).replace("\n", " · ")}
              </option>)}
            </select>
          </div>
          <div className="bank-setting">
            <label htmlFor="practice-language">Display language</label>
            <select id="practice-language" value={language} onChange={(event)=>setLanguage(event.target.value)}>
              <option>English</option><option>Hindi</option><option>Both</option>
            </select>
          </div>
          <div className="bank-setting">
            <label htmlFor="practice-order">Question order</label>
            <select id="practice-order" value={order} onChange={(event)=>setOrder(event.target.value)}>
              <option>Sequential</option><option>Random</option>
            </select>
          </div>
          <fieldset className="bank-setting bank-topics">
            <legend>Choose a topic to start, or practice all topics</legend>
            {subject?.topics.length ? <>
              <button className="bank-tag bank-tag-all bank-practice-all" type="button"
                aria-label={`Start practice with all ${subject.topics.reduce((count, topic) => count + topic.questions.length, 0)} questions across all topics`}
                onClick={()=>startQuiz(subject.topics.flatMap((topic)=>topic.questions))}>
                All topics · {subject.topics.reduce((count, topic) => count + topic.questions.length, 0)} questions
              </button>
              <div className="bank-browser-tags bank-practice-topic-tags" aria-label="Saved topics">
                {subject.topics.map((topic, index)=>(
                  <button className="bank-tag bank-tag-topic bank-practice-topic" type="button"
                    key={topic.id}
                    aria-label={`Topic ${index + 1}: ${localizedText(topic.name, language)}. Start quiz with ${topic.questions.length} questions`}
                    onClick={()=>startQuiz(topic.questions)}>
                    <span className="bank-practice-topic-title">
                      <small className="bank-practice-topic-number">
                        {String(index + 1).padStart(2, "0")}
                      </small>
                      <BankText value={topic.name} language={language}/>
                    </span>
                    <small className="bank-topic-chip-count">{topic.questions.length} questions</small>
                  </button>
                ))}
              </div>
            </> : <p className="bank-hint">No topics are available for this subject.</p>}
          </fieldset>
          {error && <p className="error" role="alert">{error}</p>}
          <div className="bank-topic-actions">
            <button className="secondary" onClick={embedded ? onBack : backToLibrary}>
              <ChevronLeft size={17}/>{embedded ? "Topics" : "All banks"}
            </button>
          </div>
        </section>
      </Page>
    );
  }

  if (page === "quiz" && quiz && currentQuestion) {
    const answer = quiz.answers[position];
    const flagged = !!quiz.flags[position];
    return (
      <Page className={pageClass}>
        <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
          <h1>Practice</h1>
          <TailwindElement as="div" $variant="flexCenterGap2">
            <button className="link" onClick={onBack}>{embedded ? "Topics" : "Home"}</button>
            <button className="link" onClick={finishQuiz}>Finish practice</button>
          </TailwindElement>
        </TailwindElement>
        <section className="glass bank-question">
          <div className="bank-question-heading">
            <h2>{currentQuestion.label || `Question ${position}`}<span> / {quiz.questions.length}</span></h2>
            <button className="review-btn" aria-pressed={flagged} onClick={()=>setQuiz((current)=>{
              const flags = {...current.flags};
              if (flags[position]) delete flags[position];
              else flags[position] = true;
              return {...current, flags};
            })}><Flag size={16} fill={flagged ? "currentColor" : "none"}/>{flagged ? "Marked for review" : "Mark for review"}</button>
          </div>
          <BankText value={currentQuestion.text} language={language} className="bank-prompt"/>
          <div className="bank-options" role="group" aria-label={`Answers for question ${position}`}>
            {currentQuestion.options.map((option)=>(
              <button className={`option bank-option${answer === option.key ? " bank-option-selected" : ""}`}
                aria-pressed={answer === option.key} key={option.key}
                onClick={()=>setQuiz((current)=>({...current, answers:{...current.answers, [position]:option.key}}))}>
                <strong>{option.key}.</strong><BankText value={option.text} language={language}/>
                {answer === option.key && <Check size={17} className="bank-check"/>}
              </button>
            ))}
          </div>
          <div className="bank-quiz-actions">
            <button className="secondary" disabled={position === 1} onClick={()=>setPosition(position - 1)}>
              <ChevronLeft size={17}/>Previous
            </button>
            <span>{Object.keys(quiz.answers).length} answered · {Object.keys(quiz.flags).length} marked</span>
            {position < quiz.questions.length
              ? <button className="secondary" onClick={()=>setPosition(position + 1)}>Next<ChevronRight size={17}/></button>
              : <button className="primary" onClick={finishQuiz}>Submit practice</button>}
          </div>
        </section>
      </Page>
    );
  }

  const result = quiz ? summarizeAttempt(quiz.questions, quiz.answers, quiz.flags) : null;
  return (
    <Page className={pageClass}>
      <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
        <h1>Practice results</h1>
        <button className="primary" onClick={embedded ? onBack : backToLibrary}>
          <RotateCcw size={16}/>New practice
        </button>
      </TailwindElement>
      {historyStatus === "saving" && <p role="status">Saving to Attempt History…</p>}
      {historyStatus === "saved" && <p role="status">Saved to Attempt History.</p>}
      {historyStatus === "error" && <p className="error" role="alert">{historyError}</p>}
      {result && <section className="glass bank-result">
        <div className="bank-score">
          <div><span>Final score</span><strong>{format(result.score)} <small>/ {format(result.total)}</small></strong></div>
          <div><span>Percentage</span><b>{format(result.percentage)}%</b></div>
          <div><span>Accuracy</span><b>{result.accuracy === null ? "—" : `${format(result.accuracy)}%`}</b></div>
        </div>
        <div className="bank-result-counts">
          <span>{result.correct} correct</span><span>{result.incorrect} incorrect</span>
          <span>{result.unattempted} unattempted</span><span>{result.markedForReview} marked for review</span>
        </div>
        <div className="bank-review-list">
          {result.rows.map((row)=>(
            <article className="bank-review-row" key={row.q}>
              <h3>{row.question.label || `Question ${row.q}`} · {row.status}</h3>
              <BankText value={row.question.text} language={language}/>
              <p>Your answer: {row.answer || "Not answered"} · Correct answer: {row.expected}</p>
              {row.question.explanation && <BankText value={row.question.explanation} language={language}/>}
            </article>
          ))}
        </div>
      </section>}
    </Page>
  );
}
