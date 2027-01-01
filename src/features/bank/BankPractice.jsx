import {useCallback, useEffect, useRef, useState} from "react";
import {
  Check, ChevronLeft, ChevronRight, CircleCheck, CircleMinus, CircleX, Flag,
  ListFilter, RotateCcw, X,
} from "lucide-react";
import {format} from "../../shared/scoring.js";
import {createAttemptTimer} from "../../shared/attemptTimer.js";
import {TimerDisplay, TimeoutModal, useAttemptTimer} from "../../shared/AttemptTimer.jsx";
import {BankText} from "./components/BankText.jsx";
import {
  localizedText,
  combineTopicBanks,
  findMatchingBankSummaries,
  filterAttemptRows,
  normalizeBank,
  selectQuestions,
  summarizeAttempt,
} from "./model.js";
import {listBanks, loadBank, userMessage} from "./services/banksApi.js";
import {attemptError, createBankAttempt} from "../practice/services/attemptsApi.js";
import { TailwindElement } from '../../shared/styles/tailwindComponents.js'
import { Loader } from "../../shared/Loader.jsx";

export function BankPractice({
  onBack,
  initialSavedAttempt = null,
  practiceSelection = null,
  embedded = false,
  initialLanguage = "English",
  initialOrder = "Sequential",
  initialQuestionCount = "all",
  activityMode = "quiz",
  timerMinutes = 0,
  onAttemptActiveChange,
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
  const [savePrompt, setSavePrompt] = useState(false);
  const [leavePrompt, setLeavePrompt] = useState(false);
  const [finishPrompt, setFinishPrompt] = useState(false);
  const [reviewFilter, setReviewFilter] = useState("All");
  const [openingSelection, setOpeningSelection] = useState(!!practiceSelection && !initialSavedAttempt);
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
    const matches = [...new Map(
      findMatchingBankSummaries(banks, practiceSelection)
        .map((item) => [item.path || item.name, item]),
    ).values()];
    if (!matches.length) {
      autoOpenedSelection.current = key;
      setError(`No saved questions were found for ${practiceSelection.subjectName}.`);
      setOpeningSelection(false);
      return;
    }
    autoOpenedSelection.current = key;
    if (matches.length > 1)
      void chooseBanks(matches, practiceSelection);
    else
      void chooseBank(matches[0], practiceSelection);
  }, [banks, loading, practiceSelection, initialSavedAttempt]);

  async function chooseBanks(items, selection) {
    setError("");
    try {
      const loaded = await Promise.all(items.map(async (item) => {
        if (!item.path) return normalizeBank(item);
        return normalizeBank((await loadBank(item.path)).bank);
      }));
      const bank = combineTopicBanks(
        loaded,
        loaded[0]?.category,
        selection.subjectName,
      );
      await chooseBank({...bank, name:selection.subjectName}, selection);
    } catch (reason) {
      setError(userMessage(reason, "We couldn't open the selected questions."));
      setOpeningSelection(false);
    }
  }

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
      if (matchingTopics.length) {
        if (activityMode === "explore")
          startExplore(matchingTopics.flatMap((topic) => topic.questions));
        else
          startQuiz(matchingTopics.flatMap((topic) => topic.questions));
      } else {
        setOpeningSelection(false);
        setPage("setup");
      }
    } catch (reason) {
      setError(userMessage(reason, "We couldn't open that question bank."));
      setOpeningSelection(false);
    }
  }

  const subject = active?.bank.subjects.find((item)=>item.id === subjectId);
  const currentQuestion = quiz?.questions[position - 1];

  function startQuiz(questions) {
    if (!questions?.length) {
      setError("No questions are available for this topic yet.");
      setOpeningSelection(false);
      return;
    }
    setError("");
    setOpeningSelection(false);
    let selected;
    try {
      selected = selectQuestions(questions, initialQuestionCount, order);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Choose a valid question count.");
      setOpeningSelection(false);
      setPage("setup");
      return;
    }
    setReviewFilter("All");
    setQuiz({
      questions:selected,
      answers:{},
      flags:{},
      timer:createAttemptTimer(timerMinutes),
    });
    setPosition(1);
    setHistoryStatus("");
    setHistoryError("");
    setSavePrompt(false);
    setPage("quiz");
  }

  function startExplore(questions) {
    if (!questions?.length) {
      setError("No questions are available for this topic yet.");
      setOpeningSelection(false);
      return;
    }
    setError("");
    setOpeningSelection(false);
    let selected;
    try {
      selected = selectQuestions(questions, initialQuestionCount, order);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Choose a valid question count.");
      setOpeningSelection(false);
      setPage("setup");
      return;
    }
    setQuiz({questions:selected, answers:{}, flags:{}, timer:null});
    setPosition(1);
    setPage("explore");
  }

  const submitQuiz = useCallback(() => {
    if (!quiz) return;
    setFinishPrompt(false);
    setPage("results");
    setQuiz((current) => current ? {...current, timer:null} : current);
    setHistoryStatus("");
    setHistoryError("");
    setSavePrompt(true);
  }, [quiz]);

  function requestFinish() {
    setFinishPrompt(true);
  }

  async function saveQuizAttempt() {
    if (!quiz) return;
    setHistoryStatus("saving");
    setHistoryError("");
    try {
      await createBankAttempt({
        title:active?.name || initialSavedAttempt?.title || "Practice",
        language,
        quiz,
      });
      setHistoryStatus("saved");
      setSavePrompt(false);
    } catch (reason) {
      setHistoryStatus("error");
      setHistoryError(attemptError(reason, "We couldn't save this quiz to Attempt History."));
    }
  }

  function requestBack() {
    if (page === "quiz" || page === "explore") setLeavePrompt(true);
    else onBack();
  }

  function leaveActivity() {
    setLeavePrompt(false);
    onBack();
  }

  const updateTimer = useCallback((timer) => {
    setQuiz((current) => current ? {...current, timer} : current);
  }, []);
  const {remainingMs, expired} = useAttemptTimer(
    page === "quiz" ? quiz?.timer : null,
    updateTimer,
    false,
  );
  useEffect(() => {
    const active = page === "quiz" || page === "explore";
    onAttemptActiveChange?.(active);
    return () => onAttemptActiveChange?.(false);
  }, [onAttemptActiveChange, page]);
  useEffect(() => {
    if (page !== "quiz" && page !== "explore") return undefined;
    const warnBeforeLeave = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warnBeforeLeave);
    return () => window.removeEventListener("beforeunload", warnBeforeLeave);
  }, [page]);
  function backToLibrary() {
    setActive(null);
    setQuiz(null);
    setPage("library");
    void refresh();
  }

  if (embedded && (openingSelection || (loading && practiceSelection))) {
    return (
      <section className="bank-practice-embedded" aria-live="polite">
        <Loader label="Opening questions…" />
      </section>
    );
  }

  if (page === "library") {
    if (embedded) {
      return (
        <section className="bank-practice-embedded" aria-live="polite">
          {(loading || openingSelection) && <Loader label="Opening questions…" />}
          {!loading && !openingSelection && error &&
            <p className="error" role="alert">{error}</p>}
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
              {loading ? <Loader size="small" label="Loading…" /> : "Refresh"}
            </button>
          </div>
          {loading ? <Loader label="Loading saved question banks…" /> :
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
          <button className="link" onClick={requestBack}>{embedded ? "Topics" : "Home"}</button>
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
    return <>
      <Page className={pageClass}>
        <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
          <h1>Practice</h1>
          <TailwindElement as="div" $variant="flexCenterGap2" className="bank-attempt-actions">
            <button className="link" onClick={requestBack}>{embedded ? "Topics" : "Home"}</button>
            <button className="primary bank-finish-button" onClick={requestFinish}>Finish practice</button>
          </TailwindElement>
        </TailwindElement>
        <section className="glass bank-question">
          <div className="bank-question-heading">
            <h2>{currentQuestion.label || `Question ${position}`}<span> / {quiz.questions.length}</span></h2>
            <TimerDisplay remainingMs={remainingMs}/>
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
              : <button className="primary" onClick={requestFinish}>Submit practice</button>}
          </div>
        </section>
      </Page>
      {leavePrompt && <LeaveActivityDialog stay={()=>setLeavePrompt(false)} leave={leaveActivity}/>}
      {finishPrompt && <FinishQuizDialog stay={()=>setFinishPrompt(false)} finish={submitQuiz}/>}
      {expired && quiz.timer && <TimeoutModal
        timer={quiz.timer}
        onTimerChange={updateTimer}
        onSubmit={submitQuiz}
      />}
    </>;
  }

  if (page === "explore" && quiz && currentQuestion) {
    return <>
        <Page className={pageClass}>
          <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
            <h1>Question Explore</h1>
            <button className="link" onClick={requestBack}>{embedded ? "Topics" : "Home"}</button>
          </TailwindElement>
          <section className="glass bank-question">
            <div className="bank-question-heading">
              <h2>{currentQuestion.label || `Question ${position}`}<span> / {quiz.questions.length}</span></h2>
            </div>
            <BankText value={currentQuestion.text} language={language} className="bank-prompt"/>
            <div className="bank-options" role="list" aria-label={`Options for question ${position}`}>
              {currentQuestion.options.map((option)=>(
                <div className={`option bank-option${currentQuestion.answer === option.key ? " bank-option-correct" : ""}`} role="listitem" key={option.key}>
                  <strong>{option.key}.</strong><BankText value={option.text} language={language}/>
                  {currentQuestion.answer === option.key && <Check size={17} className="bank-check"/>}
                </div>
              ))}
            </div>
            <p className="bank-explore-answer">Correct answer: <strong>{currentQuestion.answer}</strong></p>
            {currentQuestion.explanation && <BankText value={currentQuestion.explanation} language={language}/>}
            <div className="bank-quiz-actions">
              <button className="secondary" disabled={position === 1} onClick={()=>setPosition(position - 1)}>
                <ChevronLeft size={17}/>Previous
              </button>
              <span>Question {position} of {quiz.questions.length}</span>
              <button className="secondary" disabled={position === quiz.questions.length}
                onClick={()=>setPosition(position + 1)}>Next<ChevronRight size={17}/></button>
            </div>
          </section>
        </Page>
        {leavePrompt && <LeaveActivityDialog stay={()=>setLeavePrompt(false)} leave={leaveActivity}/>}
    </>;
  }

  const result = quiz ? summarizeAttempt(quiz.questions, quiz.answers, quiz.flags) : null;
  const reviewRows = result ? filterAttemptRows(result.rows, reviewFilter) : [];
  const reviewFilters = result ? [
    ["All", result.count],
    ["Correct", result.correct],
    ["Incorrect", result.incorrect],
    ["Unattempted", result.unattempted],
    ["Marked for review", result.markedForReview],
  ] : [];
  return (
    <Page className={pageClass}>
      <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
        <h1>Practice results</h1>
        <button className="primary" onClick={embedded ? onBack : backToLibrary}>
          <RotateCcw size={16}/>New practice
        </button>
      </TailwindElement>
      {savePrompt && <section className="glass bank-save-prompt" aria-labelledby="save-bank-attempt-title">
        <div className="bank-save-prompt-heading">
          <h2 id="save-bank-attempt-title">Save this attempt?</h2>
          <button className="icon" type="button" onClick={()=>setSavePrompt(false)} aria-label="Close save prompt"><X size={18}/></button>
        </div>
        <p>Would you like to save this quiz to Attempt History?</p>
        {historyError && <p className="error" role="alert">{historyError}</p>}
        <div className="practice-activity-actions">
          <button className="primary" type="button" disabled={historyStatus === "saving"} onClick={saveQuizAttempt}>
            {historyStatus === "saving"
              ? <Loader size="small" color="var(--btn-ink)" label="Saving…" />
              : "Save to Attempt History"}
          </button>
          <button className="secondary" type="button" disabled={historyStatus === "saving"}
            onClick={()=>setSavePrompt(false)}>Don't save</button>
        </div>
      </section>}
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
        <h2 className="section-title bank-review-title"><ListFilter/>Review questions</h2>
        <div className="filters bank-review-filters" aria-label="Filter reviewed questions">
          {reviewFilters.map(([label, count]) => (
            <button key={label} type="button" aria-pressed={reviewFilter === label}
              onClick={() => setReviewFilter(label)}>{label} ({count})</button>
          ))}
        </div>
        <div className="bank-review-list">
          {reviewRows.map((row)=>{
            const selectedOption = row.question.options.find((option) => option.key === row.answer);
            const correctOption = row.question.options.find((option) => option.key === row.expected);
            return <article className={`bank-review-row bank-review-row-${row.status.toLowerCase()}${row.flagged ? " bank-review-row-flagged" : ""}`} key={row.q}>
              <div className="bank-review-heading">
                <h3>{row.question.label || `Question ${row.q}`}</h3>
                <span className={`bank-review-status ${row.status === "Correct" ? "green" : row.status === "Incorrect" ? "red" : "muted"}`}>
                  {row.status === "Correct" ? <CircleCheck size={16}/> :
                    row.status === "Incorrect" ? <CircleX size={16}/> : <CircleMinus size={16}/>}
                  {row.status === "Skipped" ? "Unattempted" : row.status}
                </span>
                {row.flagged && <span className="bank-review-flag"><Flag size={15} fill="currentColor"/>Marked for review</span>}
              </div>
              <BankText value={row.question.text} language={language}/>
              <p>Your answer: <strong className={row.status === "Correct" ? "green" : row.status === "Incorrect" ? "red" : "muted"}>
                {row.answer || "Not answered"}
                {selectedOption && <> — <BankText value={selectedOption.text} language={language}/></>}
              </strong></p>
              <p>Correct answer: <strong className="green">
                {row.expected}{correctOption && <> — <BankText value={correctOption.text} language={language}/></>}
              </strong></p>
              {row.question.explanation && <BankText value={row.question.explanation} language={language}/>}
            </article>;
          })}
          {!reviewRows.length && <p className="bank-review-empty">No questions match this filter.</p>}
        </div>
      </section>}
      {leavePrompt && <LeaveActivityDialog stay={()=>setLeavePrompt(false)} leave={leaveActivity}/>}
    </Page>
  );
}

function LeaveActivityDialog({stay, leave}) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} aria-labelledby="leave-bank-title" onCancel={(event)=>event.preventDefault()}>
    <div className="modal-inner">
      <div className="bank-save-prompt-heading">
        <h2 id="leave-bank-title">Leave this activity?</h2>
        <button className="icon" type="button" onClick={stay} aria-label="Stay in this activity"><X size={18}/></button>
      </div>
      <p>Your current quiz answers or exploration position will be lost.</p>
      <div className="practice-activity-actions">
        <button className="secondary" type="button" onClick={stay}>Stay here</button>
        <button className="primary" type="button" onClick={leave}>Leave activity</button>
      </div>
    </div>
  </dialog>;
}

function FinishQuizDialog({stay, finish}) {
  const ref = useRef(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return <dialog ref={ref} aria-labelledby="finish-bank-title" onCancel={(event)=>{
    event.preventDefault();
    stay();
  }}>
    <div className="modal-inner">
      <h2 id="finish-bank-title">Finish this quiz?</h2>
      <p>Your answers will be submitted and you can review your result before choosing whether to save it.</p>
      <div className="practice-activity-actions">
        <button className="secondary" type="button" onClick={stay}>Continue quiz</button>
        <button className="primary" type="button" onClick={finish}>Finish quiz</button>
      </div>
    </div>
  </dialog>;
}
