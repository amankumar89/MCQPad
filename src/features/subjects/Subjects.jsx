import {BookOpenText, Layers3} from "lucide-react";
import {SUBJECT_PRESETS} from "../../../shared/questionBankConstants.js";
import { TailwindElement } from '../../shared/styles/tailwindComponents.js'

export function Subjects({ onHome }) {
  return (
    <main className="wrap subjects-page">
      <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading subjects-heading">
        <div>
          <h1>Subjects</h1>
          <p>Browse the subjects available in your question catalog.</p>
        </div>
        <button className="link" type="button" onClick={onHome}>Home</button>
      </TailwindElement>
      <section className="subjects-panel" aria-label="Available subjects">
        <div className="subjects-summary">
          <div className="subjects-summary-icon"><Layers3 size={21}/></div>
          <div>
            <span className="subjects-eyebrow">Question catalog</span>
            <h2>Explore by subject</h2>
          </div>
          <span className="subjects-count">
            <strong>{SUBJECT_PRESETS.length}</strong>
            {SUBJECT_PRESETS.length === 1 ? "subject" : "subjects"}
          </span>
        </div>
        <ol className="subjects-grid">
          {SUBJECT_PRESETS.map((subject, index) => (
            <li className="subjects-card" key={subject}>
              <span className="subjects-card-number">{String(index + 1).padStart(2, "0")}</span>
              <span className="subjects-card-icon"><BookOpenText size={19}/></span>
              <span className="subjects-card-name">{subject}</span>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}
