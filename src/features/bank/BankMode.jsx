import { useEffect, useState } from "react";
import {
  EXAM_PRESETS,
  combineTopicBanks,
  normalizeBank,
  orderQuestions,
  localizedText,
} from "./model.js";
import { Library } from "./components/Library.jsx";
import { Quiz, QuizResults, QuizSetup } from "./components/QuizFlow.jsx";
import { listBanks, loadBank as requestBank, userMessage } from "./services/banksApi.js";

export function BankMode({ onBack, onResumeChange }) {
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

  async function loadBank(name, alreadyNormalized, selection = null) {
    setError("");
    try {
      const bank = alreadyNormalized
        ? alreadyNormalized
        : normalizeBank((await requestBank(name)).bank);
      const topicName = bank.subjects[0]?.topics[0]?.name;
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

  useEffect(() => {
    if (stage === "quiz" && quiz) {
      onResumeChange?.({
        mode: "bank",
        title: active?.name || "Question Bank",
        progress: `Question ${position} / ${quiz.questions.length}`,
        detail: `${Object.keys(quiz.answers).length} answered`,
      });
    } else onResumeChange?.(null);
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
          onHome={onBack}
        />
      )}
      {stage === "results" && quiz && (
        <QuizResults
          quiz={quiz}
          language={language}
          onHome={onBack}
          onNewQuiz={() => {
            setStage("setup");
            setQuiz(null);
          }}
        />
      )}
    </div>
  );
}
