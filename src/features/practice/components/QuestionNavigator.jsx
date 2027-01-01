import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { OPTIONS, groupQuestions, questionPage, questionPageSize } from "../model.js";
import { TailwindElement } from '../../../shared/styles/tailwindComponents.js'

export function QuestionNavigator({ sheet, go, answer }) {
  const { position, answers } = sheet;
  const count = Number(sheet.config.count);
  const [jump, setJump] = useState("");
  const [pageSize, setPageSize] = useState(() => questionPageSize(window.innerWidth));
  const page = questionPage(count, position, pageSize);
  const columns = groupQuestions(page.end - page.start + 1)
    .map((group) => group.map((q) => q + page.start - 1));
  useEffect(() => {
    const resize = () => setPageSize(questionPageSize(window.innerWidth));
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    document.getElementById("omr-question-" + page.start)?.scrollIntoView({ block: "nearest" });
  }, [page.start]);
  const navigate = (q) => {
    go(q);
    setJump("");
    if (window.matchMedia("(max-width: 850px)").matches)
      document.getElementById("omr-question-" + q)?.scrollIntoView({ block: "nearest" });
  };
  const changePage = (q) => {
    go(q);
    setJump("");
    document.getElementById("omr-navigator")?.scrollIntoView({ block: "start" });
  };
  return <section className="omr-navigator" id="omr-navigator">
    <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="omr-pagination">
      <p aria-live="polite">Questions {page.start}–{page.end} of {count}</p>
      {page.totalPages > 1 && <TailwindElement as="div" $variant="flexCenterGap2" className="omr-pages">
        <button
          className="secondary"
          onClick={() => changePage(Math.max(1, page.start - pageSize))}
          disabled={page.page === 0}
        >
          <ChevronLeft size={17} />Previous page
        </button>
        <span>Page {page.page + 1} of {page.totalPages}</span>
        <button className="secondary" onClick={() => changePage(page.end + 1)} disabled={page.end === count}>
          Next page<ChevronRight size={17} />
        </button>
      </TailwindElement>}
    </TailwindElement>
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
    {count > 40 && <TailwindElement as="form" $variant="flexGap2Center" onSubmit={(e) => {
      e.preventDefault();
      if (!/^[1-9]\d*$/.test(jump) || +jump > count) return;
      e.currentTarget.querySelector("input").blur();
      navigate(+jump);
    }} className="jump">
      <label htmlFor="jump">Jump to</label>
      <input id="jump" value={jump} onChange={(e) => setJump(e.target.value)} type="text" placeholder={"1–" + count} inputMode="numeric" />
      <button className="secondary" disabled={!/^[1-9]\d*$/.test(jump) || +jump > count}>Go</button>
    </TailwindElement>}
  </section>;
}
