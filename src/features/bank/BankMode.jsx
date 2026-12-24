import { useCallback, useEffect, useRef, useState } from "react";
import {
  EXAM_PRESETS,
  combineTopicBanks,
  normalizeBank,
  orderQuestions,
  localizedText,
} from "./model.js";
import { createAttemptTimer } from "../../shared/attemptTimer.js";
import { readBankAttempt, BANK_SESSION } from "./session.js";
import { Library } from "./components/Library.jsx";
import { Quiz, QuizResults, QuizSetup } from "./components/QuizFlow.jsx";
import { listBanks, loadBank as requestBank, userMessage } from "./services/banksApi.js";
import { attemptError, createBankAttempt } from "../practice/services/attemptsApi.js";

export function BankMode({
  onBack, onResumeChange, initialTarget = null, initialSavedAttempt = null, resumeAttempt = false,
}) {
  const [savedAttempt] = useState(() => resumeAttempt ? readBankAttempt() : null);
  const [banks, setBanks] = useState([]);
  const [exams, setExams] = useState(EXAM_PRESETS);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [active, setActive] = useState(() => savedAttempt?.active || null);
  const [language, setLanguage] = useState(() =>
    initialSavedAttempt?.language || savedAttempt?.language || "English",
  );
  const [order, setOrder] = useState(() => savedAttempt?.order || "Sequential");
  const [stage, setStage] = useState(() =>
    initialSavedAttempt ? "results" : savedAttempt ? "quiz" : "library",
  );
  const [quiz, setQuiz] = useState(() => initialSavedAttempt?.quiz || savedAttempt?.quiz || null);
  const [position, setPosition] = useState(() => savedAttempt?.position || 1);
  const [timerMinutes, setTimerMinutes] = useState(0);
  const [attemptTimer, setAttemptTimer] = useState(() => savedAttempt?.timer || null);
  const [persistenceError, setPersistenceError] = useState("");
  const [historyStatus, setHistoryStatus] = useState(
    () => initialSavedAttempt ? "saved" : "",
  );
  const [historyError, setHistoryError] = useState("");
  const handledTarget = useRef(null);
  const historySaveStarted = useRef(false);
  const reportedResume = useRef(false);

  async function refresh() {
    setLoading(true);
    setError("");
    try {
      const data = await listBanks();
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

  useEffect(() => {
    if (!initialTarget || loading || error || handledTarget.current === initialTarget.key)
      return;
    handledTarget.current = initialTarget.key;
    const matching = banks.filter((bank) => initialTarget.paths.includes(bank.path));
    if (!matching.length) {
      setError(`No saved question banks were found for ${initialTarget.displayName}.`);
      return;
    }
    const category = matching[0].category;
    loadAllTopics(
      [...new Set(matching.map((bank) => bank.path))],
      {
        exam: category.exam,
        stage: category.stage,
        subject: category.subject,
      },
    );
  }, [banks, error, initialTarget, loading]);

  async function loadBank(name, alreadyNormalized, selection = null) {
    setError("");
    try {
      const bank = alreadyNormalized
        ? alreadyNormalized
        : normalizeBank((await requestBank(name)).bank);
      const selectedTopic = selection?.topicId
        ? bank.subjects.flatMap((subject) => subject.topics)
          .find((topic) => topic.id === selection.topicId)
        : bank.subjects[0]?.topics[0];
      const topicName = selectedTopic?.name;
      const displayName = localizedText(topicName, "English") ||
        banks.find((item) => item.path === name)?.name ||
        name;
      setActive({ name: displayName, bank, selection });
      setStage("setup");
    } catch (reason) {
      setError(userMessage(reason, "We couldn't open that question bank. Refresh the list and try again."));
    }
  }

  async function loadAllTopics(paths, category) {
    setError("");
    try {
      const banks = await Promise.all(paths.map(async (path) =>
        normalizeBank((await requestBank(path)).bank),
      ));
      const bank = combineTopicBanks(banks, category, category.subject);
      setActive({
        name: `${category.subject} — All topics`,
        bank,
        selection: { subject: category.subject },
      });
      setStage("setup");
    } catch (reason) {
      setError(userMessage(reason, "We couldn't open these saved topics. Refresh the list and try again."));
    }
  }

  function startQuiz(questions, questionOrder, minutes) {
    historySaveStarted.current = false;
    setHistoryStatus("");
    setHistoryError("");
    setQuiz({
      questions: orderQuestions(questions, questionOrder),
      answers: {},
      flags: {},
    });
    setPosition(1);
    setAttemptTimer(createAttemptTimer(minutes));
    setStage("quiz");
  }

  function backToLibrary() {
    setActive(null);
    setQuiz(null);
    setAttemptTimer(null);
    setStage("library");
    refresh();
  }

  const saveHistoryAttempt = useCallback(async () => {
    if (!active || !quiz || historySaveStarted.current) return;
    historySaveStarted.current = true;
    setHistoryStatus("saving");
    setHistoryError("");
    try {
      await createBankAttempt({
        title: active.name || "Question Bank",
        language,
        quiz,
      });
      setHistoryStatus("saved");
    } catch (reason) {
      historySaveStarted.current = false;
      setHistoryStatus("error");
      setHistoryError(attemptError(reason, "We couldn't save this quiz to Attempt History."));
    }
  }, [active, language, quiz]);

  const submitQuiz = useCallback(() => {
    setAttemptTimer(null);
    setStage("results");
    void saveHistoryAttempt();
  }, [saveHistoryAttempt]);

  useEffect(() => {
    try {
      if (stage === "quiz" && active && quiz) {
        localStorage.setItem(BANK_SESSION, JSON.stringify({
          stage, active, quiz, position, language, order, timer: attemptTimer,
        }));
      } else localStorage.removeItem(BANK_SESSION);
      setPersistenceError("");
    } catch {
      setPersistenceError("This question bank attempt could not be saved in this browser.");
    }
  }, [active, attemptTimer, language, order, position, quiz, stage]);

  useEffect(() => {
    if (stage === "quiz" && quiz) {
      reportedResume.current = true;
      onResumeChange?.({
        mode: "bank",
        title: active?.name || "Question Bank",
        progress: `Question ${position} / ${quiz.questions.length}`,
        detail: `${Object.keys(quiz.answers).length} answered`,
      });
    } else if (reportedResume.current) {
      reportedResume.current = false;
      onResumeChange?.(null);
    }
  }, [active, onResumeChange, position, quiz, stage]);

  return (
    <div className="bank-mode">
      {stage === "library" && (
        <main className="wrap bank-page">
          <div className="screen-heading flex items-center justify-between gap-2">
            <h1>Question Bank</h1>
            <button className="link" onClick={onBack}>Home</button>
          </div>
          <Library banks={banks} exams={exams} setExams={setExams} loading={loading}
            refresh={refresh} loadBank={loadBank} loadAllTopics={loadAllTopics} error={error} />
        </main>
      )}
      {persistenceError && <p className="error bank-persistence-error" role="alert">{persistenceError}</p>}
      {stage === "setup" && active && (
        <QuizSetup
          bank={active.bank}
          bankName={active.name}
          selection={active.selection}
          onBack={backToLibrary}
          onHome={onBack}
          onStart={startQuiz}
          language={language}
          setLanguage={setLanguage}
          order={order}
          setOrder={setOrder}
          timerMinutes={timerMinutes}
          setTimerMinutes={setTimerMinutes}
        />
      )}
      {stage === "quiz" && quiz && (
        <Quiz
          quiz={quiz}
          setQuiz={setQuiz}
          position={position}
          setPosition={setPosition}
          timer={attemptTimer}
          setTimer={setAttemptTimer}
          onSubmit={submitQuiz}
          language={language}
          onHome={onBack}
        />
      )}
      {stage === "results" && quiz && (
        <QuizResults
          quiz={quiz}
          language={initialSavedAttempt?.language || language}
          historyStatus={historyStatus}
          historyError={historyError}
          onSaveHistory={saveHistoryAttempt}
          onHome={onBack}
          onNewQuiz={() => {
            setQuiz(null);
            if (initialSavedAttempt) {
              setActive(null);
              setHistoryStatus("");
              setStage("library");
            } else setStage("setup");
          }}
        />
      )}
    </div>
  );
}
