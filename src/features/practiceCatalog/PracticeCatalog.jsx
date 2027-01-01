import { useEffect, useState } from "react";
import { BookOpenText } from "lucide-react";
import { mergeSubjects } from "./model.js";
import { loadPracticeCatalog } from "./services/practiceCatalogApi.js";
import { BankPractice } from "../bank/BankPractice.jsx";
import { TailwindElement } from '../../shared/styles/tailwindComponents.js'
import { isValidTimerMinutes } from "../../shared/attemptTimer.js";
import { TimerSelector } from "../../shared/AttemptTimer.jsx";
import { Loader } from "../../shared/Loader.jsx";

export function PracticeCatalog({
  onHome,
  initialSavedAttempt = null,
  onCloseSavedAttempt,
  onAttemptActiveChange,
}) {
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activePractice, setActivePractice] = useState(null);
  const [activitySetup, setActivitySetup] = useState(null);
  const [language, setLanguage] = useState("English");
  const [order, setOrder] = useState("Sequential");
  const [timerMinutes, setTimerMinutes] = useState(0);
  const [timerTried, setTimerTried] = useState(false);
  const [questionCountMode, setQuestionCountMode] = useState("all");
  const [customQuestionCount, setCustomQuestionCount] = useState("");
  const [countTried, setCountTried] = useState(false);

  useEffect(() => {
    let active = true;
    loadPracticeCatalog().then(({ subjects: savedSubjects, presets = [], bankSubjects = [] }) => {
      if (!active) return;
      const merged = mergeSubjects(
        savedSubjects,
        presets.map((name) => ({ name, topics: [] })),
        bankSubjects,
      );
      setSubjects(merged);
      setSelectedSubject(merged[0]?.name || "");
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "We couldn't load the Practice subjects.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (initialSavedAttempt)
      setActivePractice({ savedAttempt: initialSavedAttempt });
  }, [initialSavedAttempt]);

  const currentSubject = subjects.find((subject) => subject.name === selectedSubject);
  const selectedQuestionCount = questionCountMode === "all"
    ? "all"
    : customQuestionCount;
  const startQuiz = () => {
    if (questionCountMode === "custom" && !/^[1-9]\d*$/.test(customQuestionCount)) {
      setCountTried(true);
      return;
    }
    if (!isValidTimerMinutes(timerMinutes)) {
      setTimerTried(true);
      return;
    }
    setActivePractice({
      selection: activitySetup,
      mode: "quiz",
      language,
      order,
      questionCount: selectedQuestionCount,
      timerMinutes,
    });
  };
  const startExplore = () => {
    if (questionCountMode === "custom" && !/^[1-9]\d*$/.test(customQuestionCount)) {
      setCountTried(true);
      return;
    }
    setActivePractice({
      selection: activitySetup,
      mode: "explore",
      language,
      order,
      questionCount: selectedQuestionCount,
      timerMinutes: 0,
    });
  };
  if (activePractice) {
    return (
      <main className="wrap practice-catalog-page">
        <BankPractice
          embedded
          onBack={() => {
            setActivePractice(null);
            if (activePractice.savedAttempt) onCloseSavedAttempt?.();
          }}
          initialSavedAttempt={activePractice.savedAttempt || null}
          practiceSelection={activePractice.selection || null}
          activityMode={activePractice.mode}
          initialLanguage={activePractice.language}
          initialOrder={activePractice.order}
          initialQuestionCount={activePractice.questionCount || "all"}
          timerMinutes={activePractice.timerMinutes}
          onAttemptActiveChange={onAttemptActiveChange}
        />
      </main>
    );
  }

  if (activitySetup) {
    return (
      <main className="wrap practice-catalog-page">
        <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
          <div>
            <h1>Choose your practice</h1>
            <p>{activitySetup.subjectName} · {activitySetup.topicNames.join(", ")}</p>
          </div>
          <button className="link" type="button" onClick={() => setActivitySetup(null)}>Back to topics</button>
        </TailwindElement>
        <section className="glass bank-settings practice-activity-setup" aria-labelledby="activity-choice-title">
          <h2 id="activity-choice-title">What would you like to do?</h2>
          <div className="practice-catalog-options">
            <div className="bank-setting">
              <label htmlFor="catalog-practice-language">Display language</label>
              <select id="catalog-practice-language" value={language}
                onChange={(event) => setLanguage(event.target.value)}>
                <option>English</option><option>Hindi</option><option>Both</option>
              </select>
            </div>
            <div className="bank-setting">
              <label htmlFor="catalog-practice-order">Question order</label>
              <select id="catalog-practice-order" value={order}
                onChange={(event) => setOrder(event.target.value)}>
                <option>Sequential</option><option>Random</option>
              </select>
            </div>
          </div>
          <fieldset className="practice-topic-mode practice-question-count">
            <legend>How many questions?</legend>
            <label>
              <input type="radio" name="practice-question-count" value="all"
                checked={questionCountMode === "all"}
                onChange={() => { setQuestionCountMode("all"); setCountTried(false); }}/>
              All questions
            </label>
            <label>
              <input type="radio" name="practice-question-count" value="custom"
                checked={questionCountMode === "custom"}
                onChange={() => setQuestionCountMode("custom")}/>
              Custom
            </label>
            {questionCountMode === "custom" && <div className="bank-setting practice-custom-count">
              <label htmlFor="catalog-question-count">Question count</label>
              <input id="catalog-question-count" type="text" inputMode="numeric"
                value={customQuestionCount} placeholder="Enter a whole number"
                onChange={(event) => setCustomQuestionCount(event.target.value.trim())}/>
              {countTried && <p className="error" role="alert">Enter a whole number greater than zero.</p>}
            </div>}
          </fieldset>
          <TimerSelector value={timerMinutes} onChange={setTimerMinutes}
            showError={timerTried && !isValidTimerMinutes(timerMinutes)}
            id="catalog-practice-timer"/>
          <p className="bank-hint">Choose Off / No Timer for an untimed quiz.</p>
          <div className="practice-activity-actions">
            <button className="primary" type="button" onClick={startQuiz}>Attempt Quiz</button>
            <button className="secondary" type="button" onClick={startExplore}>Question Explore</button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="wrap practice-catalog-page">
      <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading practice-catalog-heading">
        <div>
          <h1>Practice</h1>
          <p>Choose a subject to view its available topics.</p>
        </div>
        <button className="link" type="button" onClick={onHome}>Home</button>
      </TailwindElement>

      {error && <p className="error" role="alert">{error}</p>}
      {loading ? <Loader label="Loading subjects…" /> : (
        <section className="practice-catalog-layout practice-subjects-only" aria-label="Practice subjects">
          <section className="glass practice-subject-panel" aria-label="Subjects">
            <h2>Subjects</h2>
            <div className="practice-subject-list">
              {subjects.map((subject) => (
                <button key={subject.name} type="button" className="practice-subject-button"
                  aria-pressed={selectedSubject === subject.name} onClick={() => setSelectedSubject(subject.name)}>
                  <BookOpenText size={17}/>
                  <span>{subject.name}</span>
                  <small>{subject.topics.length}</small>
                </button>
              ))}
              {!subjects.length && !error && <p>No subjects are available yet.</p>}
            </div>
          </section>

          {currentSubject && (
            <section className="glass practice-topic-panel" aria-label={`${currentSubject.name} topics`}>
              <div className="practice-topic-heading">
                <div><span className="subjects-eyebrow">Selected subject</span><h2>{currentSubject.name}</h2></div>
                <span className="subjects-count"><strong>{currentSubject.topics.length}</strong> topics</span>
              </div>
              {currentSubject.topics.length ? (
                <>
                  <button className="bank-tag bank-tag-all bank-practice-all" type="button"
                    aria-label={`Choose a practice activity for all topics in ${currentSubject.name}`}
                    onClick={() => setActivitySetup({
                      subjectName: currentSubject.name,
                      topicNames: currentSubject.topics,
                    })}>
                    All topics
                  </button>
                  <div className="bank-browser-tags bank-practice-topic-tags" aria-label="Saved topics">
                    {currentSubject.topics.map((topic, index) => (
                      <button key={`${topic.toLocaleLowerCase()}-${index}`}
                        className="bank-tag bank-tag-topic bank-practice-topic" type="button"
                        aria-label={`Topic ${index + 1}: ${topic}. Choose a practice activity`}
                        onClick={() => setActivitySetup({
                          subjectName: currentSubject.name,
                          topicNames: [topic],
                        })}>
                        <span className="bank-practice-topic-title">
                          <small className="bank-practice-topic-number">
                            {String(index + 1).padStart(2, "0")}
                          </small>
                          <span className="bank-text">{topic}</span>
                        </span>
                        <small className="bank-topic-chip-count">Choose activity</small>
                      </button>
                    ))}
                  </div>
                </>
              ) : <p className="practice-topic-empty">No topics are available for this subject yet.</p>}
            </section>
          )}
        </section>
      )}
    </main>
  );
}
