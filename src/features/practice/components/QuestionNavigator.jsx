import { useState } from "react";
import { OPTIONS, groupQuestions } from "../model.js";

export function QuestionNavigator({ sheet, go, answer }) {
  const { position, answers } = sheet;
  const count = Number(sheet.config.count);
  const [jump, setJump] = useState("");
  const columns = groupQuestions(count);
  const navigate = (q) => {
    go(q);
    setJump("");
    if (window.matchMedia("(max-width: 850px)").matches)
      document.getElementById("omr-question-" + q)?.scrollIntoView({ block: "nearest" });
  };
  return <section className="omr-navigator">
    <div className="omr-rows">
      {columns.map((questions) => <div className="omr-column" key={questions[0]}>
        {questions.map((q) => <div id={"omr-question-" + q} className={"omr-row" + (position === q ? " current" : "")} key={q}>
          <button className="omr-number" onClick={() => navigate(q)} aria-label={"Go to question " + q}>{q}</button>
          <div className="omr-bubbles" role="group" aria-label={"Answer question " + q}>
            {OPTIONS.map((option) => <button
              key={option}
              className={"omr-bubble" + (answers[q] === option ? " selected" : "")}
              aria-pressed={answers[q] === option}
              aria-label={"Question " + q + " option " + option}
              onClick={() => answer(q, option)}
            ><span>{option}</span></button>)}
          </div>
        </div>)}
      </div>)}
    </div>
    {count > 40 && <form onSubmit={(e) => {
      e.preventDefault();
      if (!/^[1-9]\d*$/.test(jump) || +jump > count) return;
      e.currentTarget.querySelector("input").blur();
      navigate(+jump);
    }} className="jump flex gap-2 items-center">
      <label htmlFor="jump">Jump to</label>
      <input id="jump" value={jump} onChange={(e) => setJump(e.target.value)} type="text" placeholder={"1–" + count} inputMode="numeric" />
      <button className="secondary" disabled={!/^[1-9]\d*$/.test(jump) || +jump > count}>Go</button>
    </form>}
  </section>;
}
