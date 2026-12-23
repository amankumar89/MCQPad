import { useEffect } from "react";
import {
  Flag,
  RotateCcw,
  Check,
  CheckCheck,
  Eraser,
  Keyboard,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { OPTIONS, practiceAction } from "../model.js";
import { Stats } from "./ProgressStats.jsx";
import { QuestionNavigator } from "./QuestionNavigator.jsx";

export function Practice({ sheet, setSheet, reset, paused }) {
  const { position: q, answers, flags, config } = sheet;
  const last = q === Number(config.count);
  const answer = answers[q];
  const action = (value) => setSheet((s) => practiceAction(s, value));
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
  return <main className="workspace wrap">
    <div className="screen-heading flex items-center justify-between gap-2">
      <h1>Answer sheet</h1>
      <button className="link" onClick={reset}><RotateCcw size={16} />New practice</button>
    </div>
    <Stats sheet={sheet} />
    <div className="practice-grid grid">
      <section className="glass question" id="question">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 aria-live="polite" aria-atomic="true">Question {q}<span> / {config.count}</span></h2>
          <button className="review-btn" onClick={() => action("flag")} aria-pressed={!!flags[q]}>
            <Flag size={16} fill={flags[q] ? "currentColor" : "none"} />{flags[q] ? "Marked for review" : "Mark for review"}
          </button>
        </div>
        <div className="answer-top flex items-center justify-between">
          <p>Select your answer</p>
          <button disabled={!answer} className="link" onClick={() => action("clear")}><Eraser size={16} />Clear</button>
        </div>
        <div className="options grid grid-cols-4" role="group" aria-label={"Answer question " + q}>
          {OPTIONS.map((a) => <button key={a} aria-pressed={answer === a} className="option" onClick={() => action(a)}>
            {a}{answer === a && <Check size={17} className="opt-check" />}
          </button>)}
        </div>
        <div className="help flex items-center gap-2">
          <Keyboard size={18} /><span>{last ? "Last question. You can still change any answer." : "Press A–D or 1–4 to answer and advance."}</span>
        </div>
        <div className="action-row flex items-center justify-between">
          <button className="secondary" disabled={q === 1} onClick={() => action("previous")}><ChevronLeft size={17} />Previous</button>
          <button className="link" disabled={last} onClick={() => action("next")}>Skip</button>
          <button className="secondary next" disabled={last} onClick={() => action("next")}>Next<ChevronRight size={17} /></button>
        </div>
        <button className="primary finish w-full" onClick={() => setSheet({ ...sheet, page: "key" })}><CheckCheck size={20} />Finish practice</button>
      </section>
      <QuestionNavigator sheet={sheet} go={action} />
    </div>
  </main>;
}
