import {
  Flag,
  ClipboardList,
  CircleCheck,
  CircleDashed,
} from "lucide-react";

export function Stats({ sheet }) {
  const count = +sheet.config.count;
  const answered = Object.keys(sheet.answers).length;
  const pct = answered / count * 100;
  const progress = pct > 0 && pct < .1 ? "<0.1"
    : pct > 99.9 && pct < 100 ? ">99.9" : Number(pct.toFixed(1));
  return <section className="glass progress-card" aria-label="Progress">
    <div className="stats grid grid-cols-4">
      {[[ClipboardList, "Total", count, "blue"], [CircleCheck, "Answered", answered, "green"],
        [CircleDashed, "Remaining", count - answered, "muted"], [Flag, "For review", Object.keys(sheet.flags).length, "amber"]].map(([Icon, label, value, color]) =>
        <div key={label} className="stat">
          <Icon className={color} size={21} />
          <div><span>{label}</span><strong>{value}</strong></div>
        </div>)}
    </div>
    <div className="bar-wrap flex items-center gap-3">
      <div className="bar grow" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={count} aria-valuenow={answered}>
        <div style={{ width: answered / count * 100 + "%" }} />
      </div><span>{progress}%</span>
    </div>
  </section>;
}
