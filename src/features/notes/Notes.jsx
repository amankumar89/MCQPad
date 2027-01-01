import { useEffect, useState } from "react";
import { BookOpenText } from "lucide-react";
import { mergeSubjects } from "../practiceCatalog/model.js";
import { loadPracticeCatalog } from "../practiceCatalog/services/practiceCatalogApi.js";

export function Notes({ onHome }) {
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    loadPracticeCatalog().then(({ subjects: savedSubjects, presets = [], bankSubjects = [] }) => {
      if (!active) return;
      const merged = mergeSubjects(
        savedSubjects,
        presets.map((name) => ({ name, topics: [] })),
        bankSubjects,
      );
      setSubjects(merged);
      setSelectedSubject(merged[0]?.name || "");
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "We couldn't load the Notes subjects.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const currentSubject = subjects.find((subject) => subject.name === selectedSubject);

  return (
    <main className="wrap practice-catalog-page">
      <div className="screen-heading practice-catalog-heading flex items-center justify-between gap-2">
        <div>
          <h1>Notes</h1>
          <p>Choose a subject to view its notes.</p>
        </div>
        <button className="link" type="button" onClick={onHome}>Home</button>
      </div>

      {error && <p className="error" role="alert">{error}</p>}
      {loading ? <p role="status">Loading subjects…</p> : (
        <section className="practice-catalog-layout practice-subjects-only" aria-label="Notes by subject">
          <section className="glass practice-subject-panel" aria-label="Subjects">
            <h2>Subjects</h2>
            <div className="practice-subject-list">
              {subjects.map((subject) => (
                <button key={subject.name} type="button" className="practice-subject-button"
                  aria-pressed={selectedSubject === subject.name} onClick={() => setSelectedSubject(subject.name)}>
                  <BookOpenText size={17}/>
                  <span>{subject.name}</span>
                </button>
              ))}
              {!subjects.length && !error && <p>No subjects are available yet.</p>}
            </div>
          </section>

          {currentSubject && (
            <section className="glass practice-topic-panel" aria-label={`${currentSubject.name} notes`}>
              <div className="practice-topic-heading">
                <div><span className="subjects-eyebrow">Selected subject</span><h2>{currentSubject.name}</h2></div>
              </div>
              <p className="practice-topic-empty">No notes have been added for this subject yet.</p>
            </section>
          )}
        </section>
      )}
    </main>
  );
}
