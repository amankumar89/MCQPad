import { useState } from "react";
import { BookOpenText } from "lucide-react";
import { SUBJECT_PRESETS } from "../../../shared/questionBankConstants.js";

export function Notes({ onHome }) {
  const [selectedSubject, setSelectedSubject] = useState(SUBJECT_PRESETS[0] || "");

  return (
    <main className="wrap practice-catalog-page">
      <div className="screen-heading practice-catalog-heading flex items-center justify-between gap-2">
        <div>
          <h1>Notes</h1>
          <p>Choose a subject to view its notes.</p>
        </div>
        <button className="link" type="button" onClick={onHome}>Home</button>
      </div>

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

        {selectedSubject && (
          <section className="glass practice-topic-panel" aria-label={`${selectedSubject} notes`}>
            <div className="practice-topic-heading">
              <div><span className="subjects-eyebrow">Selected subject</span><h2>{selectedSubject}</h2></div>
            </div>
            <p className="practice-topic-empty">No notes have been added for this subject yet.</p>
          </section>
        )}
      </section>
    </main>
  );
}
