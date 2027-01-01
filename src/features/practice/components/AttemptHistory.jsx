import { CalendarClock, History, RotateCcw, Trash2 } from "lucide-react";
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
  deleting,
  clearing,
  onBack,
  onOpen,
  onDelete,
  onClearAll,
  onRefresh,
}) {
  return (
    <main className="wrap attempt-history-page">
      <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
        <h1>Attempt History</h1>
        <button className="link" onClick={onBack}><RotateCcw size={16}/>Back to practice</button>
      </TailwindElement>
      <section className="glass attempt-history-card" aria-labelledby="attempt-history-title">
        <div className="bank-heading attempt-history-heading">
          <History aria-hidden="true"/>
          <div className="attempt-history-heading-content">
            <div className="attempt-history-title-row">
              <h2 id="attempt-history-title">Saved attempts</h2>
              {!!attempts.length && <button className="secondary danger-action attempt-history-clear" type="button"
                disabled={loading || !!opening || !!deleting || clearing}
                onClick={() => {
                  if (window.confirm("Clear all saved attempts? This cannot be undone.")) onClearAll();
                }}>
                {clearing ? <Loader size="small" label="Clearing…" /> : <><Trash2 size={16}/>Clear all</>}
              </button>}
            </div>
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
                <div className="attempt-history-actions">
                  <button className="secondary attempt-history-open" disabled={!!opening || !!deleting || clearing}
                    onClick={() => onOpen(id)}>
                    {opening === id ? <Loader size="small" label="Opening…" /> : "Open"}
                  </button>
                  <button className="secondary danger-action" type="button" aria-label={`Delete saved attempt ${attemptDate(id)}`}
                    disabled={!!opening || !!deleting || clearing}
                    onClick={() => onDelete(id)}>
                    {deleting === id ? <Loader size="small" label="Deleting…" /> : <Trash2 size={16}/>}
                  </button>
                </div>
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
