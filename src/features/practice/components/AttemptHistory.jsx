import { CalendarClock, History, RotateCcw } from "lucide-react";
import { TailwindElement } from '../../../shared/styles/tailwindComponents.js'
import { Loader } from "../../../shared/Loader.jsx";

function attemptDate(id) {
  const timestamp = Number(id.slice(0, id.indexOf("-")));
  return Number.isFinite(timestamp) ? new Date(timestamp).toLocaleString() : "Saved attempt";
}

export function AttemptHistory({
  attempts,
  loading,
  error,
  opening,
  onBack,
  onOpen,
  onRefresh,
}) {
  return (
    <main className="wrap attempt-history-page">
      <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
        <h1>Attempt History</h1>
        <button className="link" onClick={onBack}><RotateCcw size={16}/>Back to practice</button>
      </TailwindElement>
      <section className="glass attempt-history-card" aria-labelledby="attempt-history-title">
        <div className="bank-heading">
          <History aria-hidden="true"/>
          <div>
            <h2 id="attempt-history-title">Saved attempts</h2>
            <p>Stored in the configured GitHub repository.</p>
          </div>
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        {loading ? (
          <p className="attempt-history-empty"><Loader label="Loading saved attempts…" /></p>
        ) : attempts.length ? (
          <ol className="attempt-history-list">
            {attempts.map(({ id }) => (
              <li className="attempt-history-entry" key={id}>
                <div>
                  <strong>Saved attempt</strong>
                  <span><CalendarClock size={15}/>{attemptDate(id)}</span>
                </div>
                <button className="secondary" disabled={!!opening} onClick={() => onOpen(id)}>
                  {opening === id ? <Loader size="small" label="Opening…" /> : "Open attempt"}
                </button>
              </li>
            ))}
          </ol>
        ) : !error ? (
          <p className="attempt-history-empty">No attempts have been saved yet.</p>
        ) : null}
        <button className="link bank-refresh" type="button" onClick={onRefresh} disabled={loading}>
          Refresh history
        </button>
      </section>
    </main>
  );
}
