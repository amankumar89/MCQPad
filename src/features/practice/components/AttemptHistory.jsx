import { CalendarClock, History, Play, RotateCcw } from "lucide-react";
import { format, parseKey, scoreSession } from "../model.js";

function summary(entry) {
  const { sheet } = entry;
  const answered = Object.keys(sheet.answers).length;
  if (sheet.page !== "results") return `${answered} of ${sheet.config.count} answered`;
  const result = scoreSession(sheet, parseKey(sheet.key, Number(sheet.config.count)).answers);
  return `${format(result.score)} / ${format(result.total)} · ${format(result.percentage)}%`;
}

export function AttemptHistory({ attempts, onBack, onOpen }) {
  return (
    <main className="wrap attempt-history-page">
      <div className="screen-heading flex items-center justify-between gap-2">
        <h1>Attempt History</h1>
        <button className="link" onClick={onBack}><RotateCcw size={16}/>Back to practice</button>
      </div>
      <section className="glass attempt-history-card" aria-labelledby="attempt-history-title">
        <div className="bank-heading">
          <History aria-hidden="true"/>
          <div>
            <h2 id="attempt-history-title">Your last 30 attempts</h2>
            <p>Saved on this device. In-progress attempts can be resumed.</p>
          </div>
        </div>
        {attempts.length ? (
          <ol className="attempt-history-list">
            {attempts.map((entry) => {
              const completed = entry.sheet.page === "results";
              return (
                <li className="attempt-history-entry" key={entry.id}>
                  <div>
                    <strong>{completed ? "Completed practice" : "Practice in progress"}</strong>
                    <span><CalendarClock size={15}/>{new Date(entry.updatedAt).toLocaleString()}</span>
                    <span>{entry.sheet.config.count} questions · {summary(entry)}</span>
                  </div>
                  <button className="secondary" onClick={() => onOpen(entry.sheet)}>
                    <Play size={16}/>{completed ? "View results" : "Resume"}
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="attempt-history-empty">Your attempts will appear here after you start a practice.</p>
        )}
      </section>
    </main>
  );
}
