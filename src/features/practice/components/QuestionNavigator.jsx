import { useEffect, useState } from "react";
import {
  Flag,
  Grid2X2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

export function QuestionNavigator({ sheet, go }) {
  const { position, answers, flags } = sheet;
  const count = Number(sheet.config.count);
  const size = 40;
  const [start, setStart] = useState(() => Math.floor((position - 1) / size) * size + 1);
  const [jump, setJump] = useState("");
  useEffect(() => setStart(Math.floor((position - 1) / size) * size + 1), [position]);
  const end = Math.min(start + size - 1, count);
  const marked = Object.keys(flags).map(Number);
  const nextFlag = marked.find((q) => q > position) || marked[0];
  const navigate = (q) => {
    go(q);
    setStart(Math.floor((q - 1) / size) * size + 1);
    setJump("");
    if (window.matchMedia("(max-width: 850px)").matches)
      document.getElementById("question").scrollIntoView({ block: "start" });
  };
  return <section className="glass navigator">
    <h2 className="section-title"><Grid2X2 />Question navigator</h2>
    {count > size && <div className="range flex items-center justify-between">
      <button className="icon" onClick={() => setStart(start - size)} disabled={start === 1} aria-label="Previous question group"><ChevronLeft size={19} /></button>
      <span>{start}–{end} of {count}</span>
      <button className="icon" onClick={() => setStart(start + size)} disabled={end === count} aria-label="Next question group"><ChevronRight size={19} /></button>
    </div>}
    <div className={"numbers grid " + (count > 9999 ? "big" : "")}>
      {Array.from({ length: end - start + 1 }, (_, i) => i + start).map((q) => {
        const desc = "Question " + q + ", " + (answers[q] ? "answered " + answers[q] : "pending") + (flags[q] ? ", marked for review" : "");
        return <button aria-current={position === q ? "step" : undefined} aria-label={desc} title={desc}
          key={q} className={"number" + (answers[q] ? " done" : "") + (flags[q] ? " flagged" : "")}
          onClick={() => navigate(q)}>{q}{flags[q] && <span className="corner" />}</button>;
      })}
    </div>
    <div className="legend flex flex-wrap">
      <span><i className="done" />Answered</span><span><i />Pending</span>
      <span><i className="flagged" />Review</span><span><i className="now" />Current</span>
    </div>
    {nextFlag && nextFlag !== position && <button className="link flag-jump" onClick={() => navigate(nextFlag)}>
      <Flag size={15} />Next flagged question ({nextFlag})
    </button>}
    {count > size && <form onSubmit={(e) => {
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
