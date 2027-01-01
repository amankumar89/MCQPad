import { useState } from "react";
import { BookOpenText } from "lucide-react";
import { SUBJECT_PRESETS } from "../../../shared/questionBankConstants.js";
import { TailwindElement } from '../../shared/styles/tailwindComponents.js'

export function Notes({ onHome }) {
  const [selectedSubject, setSelectedSubject] = useState("");

  return (
    <main className="wrap practice-catalog-page">
      <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading practice-catalog-heading">
        <div>
          <h1>Notes</h1>
          <p>Choose a subject to view its notes.</p>
        </div>
        <button className="link" type="button" onClick={onHome}>Home</button>
      </TailwindElement>

      <section className="practice-catalog-layout practice-subjects-only" aria-label="Notes by subject">
        <section className="glass practice-subject-panel" aria-label="Subjects">
          <h2>Subjects</h2>
          <div className="practice-subject-list">
            {SUBJECT_PRESETS.map((subject) => (
              <button key={subject} type="button" className="practice-subject-button"
                aria-pressed={selectedSubject === subject} onClick={() => setSelectedSubject(subject)}>
                <BookOpenText size={17}/>
                <span>{subject}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="glass practice-topic-panel" aria-label="Subject notes">
          <div className="practice-topic-heading">
            <div>
              <span className="subjects-eyebrow">{selectedSubject ? "Selected subject" : "Notes"}</span>
              <h2>{selectedSubject || "Select a subject"}</h2>
            </div>
          </div>
          <p className="practice-topic-empty">
            {selectedSubject ? "No notes found for this subject." : "Choose a subject to view its notes."}
          </p>
        </section>
      </section>
    </main>
  );
}
