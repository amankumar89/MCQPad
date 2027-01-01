import { useCallback, useEffect } from "react";
import { RotateCcw, CheckCheck, ChevronLeft, ChevronRight } from "lucide-react";
import { OPTIONS, practiceAction } from "../model.js";
import { QuestionNavigator } from "./QuestionNavigator.jsx";
import { TimerDisplay, TimeoutModal, useAttemptTimer } from "../../../shared/AttemptTimer.jsx";
import { TailwindElement } from '../../../shared/styles/tailwindComponents.js'

export function Practice({ sheet, setSheet, reset, onFinish, onHome, paused }) {
  const { answers, config } = sheet;
  const updateTimer = useCallback((timer) => {
    setSheet((current) => current ? { ...current, timer } : current);
  }, [setSheet]);
  const { remainingMs, expired } = useAttemptTimer(sheet.timer, updateTimer, paused);
  const action = (value) => setSheet((s) => practiceAction(s, value));
  const answerQuestion = (q, option) => setSheet((s) => {
    const selected = practiceAction(practiceAction(s, q), option);
    return { ...selected, position: q };
  });
  const count = Number(config.count);
  const answered = Object.keys(answers).length;
  const submitAttempt = () => {
    onFinish();
  };
  useEffect(() => {
    if (paused) return;
    const handle = (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey || e.isComposing ||
        e.target.closest("input,textarea,select,dialog,[contenteditable]")) return;
      const k = e.key.toUpperCase();
      const key = OPTIONS.includes(k) ? k : ({
        "1": "A", "2": "B", "3": "C", "4": "D", R: "flag", S: "next",
        ARROWLEFT: "previous", ARROWRIGHT: "next", BACKSPACE: "clear",
      })[k];
      if (!key) return;
      e.preventDefault();
      if (e.repeat && !["ARROWLEFT", "ARROWRIGHT"].includes(k)) return;
      setSheet((s) => practiceAction(s, key));
    };
    window.addEventListener("keydown", handle);
    return () => window.removeEventListener("keydown", handle);
  }, [paused, setSheet]);
  return <>
    <main className="workspace wrap">
    <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
      <h1>OMR Sheet</h1>
      <TailwindElement as="div" $variant="flexCenterGap2">
        <button className="link" onClick={onHome}>Home</button>
        <button className="link" onClick={reset}><RotateCcw size={16} />Reset</button>
      </TailwindElement>
    </TailwindElement>
    <section className="glass omr-sheet" id="question">
      <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="omr-heading">
        <div>
          <h2>Select options</h2>
          <p>{answered} of {count} answered</p>
        </div>
        <TimerDisplay remainingMs={remainingMs}/>
        <div className="omr-options" aria-hidden="true">
          {OPTIONS.map((option) => <span key={option}>{option}</span>)}
        </div>
      </TailwindElement>
      <QuestionNavigator sheet={sheet} go={action} answer={answerQuestion} />
      <TailwindElement as="div" $variant="flexCenterBetween" className="omr-footer">
        <button className="link" onClick={() => action("clear")} disabled={!answers[sheet.position]}>
          Clear current
        </button>
        <button className="secondary" onClick={() => action("previous")} disabled={sheet.position === 1}>
          <ChevronLeft size={17} />Previous
        </button>
        <button className="secondary" onClick={() => action("next")} disabled={sheet.position === count}>
          Next<ChevronRight size={17} />
        </button>
      </TailwindElement>
      <TailwindElement as="button" $variant="fullWidth" className="primary finish" onClick={submitAttempt}><CheckCheck size={20} />Finish practice</TailwindElement>
    </section>
    </main>
    {expired && <TimeoutModal timer={sheet.timer} onTimerChange={updateTimer} onSubmit={submitAttempt}/>}
  </>;
}
