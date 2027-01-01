import { useEffect, useState } from "react";
import { BookOpenText } from "lucide-react";
import { mergeSubjects } from "./model.js";
import { loadPracticeCatalog } from "./services/practiceCatalogApi.js";
import { TailwindElement } from '../../shared/styles/tailwindComponents.js'

export function PracticeCatalog({ onHome, onStartPractice }) {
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
      if (active) setError(reason instanceof Error ? reason.message : "We couldn't load the Practice subjects.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  const currentSubject = subjects.find((subject) => subject.name === selectedSubject);

  return (
    <main className="wrap practice-catalog-page">
      <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading practice-catalog-heading">
        <div>
          <h1>Practice</h1>
          <p>Choose a subject to view its available topics.</p>
        </div>
        <button className="link" type="button" onClick={onHome}>Home</button>
      </TailwindElement>

      {error && <p className="error" role="alert">{error}</p>}
      {loading ? <p role="status">Loading subjects…</p> : (
        <section className="practice-catalog-layout practice-subjects-only" aria-label="Practice subjects">
          <section className="glass practice-subject-panel" aria-label="Subjects">
            <h2>Subjects</h2>
            <div className="practice-subject-list">
              {subjects.map((subject) => (
                <button key={subject.name} type="button" className="practice-subject-button"
                  aria-pressed={selectedSubject === subject.name} onClick={() => setSelectedSubject(subject.name)}>
                  <BookOpenText size={17}/>
                  <span>{subject.name}</span>
                  <small>{subject.topics.length}</small>
                </button>
              ))}
              {!subjects.length && !error && <p>No subjects are available yet.</p>}
            </div>
          </section>

          {currentSubject && (
            <section className="glass practice-topic-panel" aria-label={`${currentSubject.name} topics`}>
              <div className="practice-topic-heading">
                <div><span className="subjects-eyebrow">Selected subject</span><h2>{currentSubject.name}</h2></div>
                <span className="subjects-count"><strong>{currentSubject.topics.length}</strong> topics</span>
              </div>
              {currentSubject.topics.length ? (
                <ol className="practice-topic-list">
                  {currentSubject.topics.map((topic, index) => (
                    <li key={`${topic.toLocaleLowerCase()}-${index}`}>
                      <span className="practice-topic-number">{String(index + 1).padStart(2, "0")}</span>
                      <span className="practice-topic-name">{topic}</span>
                    </li>
                  ))}
                </ol>
              ) : <p className="practice-topic-empty">No topics are available for this subject yet.</p>}
              <button className="primary practice-start-button" type="button"
                onClick={() => onStartPractice(currentSubject.name, currentSubject.topics)}>
                Practice saved questions
              </button>
            </section>
          )}
        </section>
      )}
    </main>
  );
}
