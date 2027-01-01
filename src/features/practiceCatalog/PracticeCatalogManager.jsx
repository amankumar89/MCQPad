import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Plus } from "lucide-react";
import { SUBJECT_PRESETS } from "../../../shared/questionBankConstants.js";
import { addSubject, addTopic, mergeSubjects, moveSubject, moveTopic } from "./model.js";
import { loadPracticeCatalog, savePracticeCatalog } from "./services/practiceCatalogApi.js";

export function PracticeCatalogManager() {
  const [subjects, setSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [topicName, setTopicName] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    let active = true;
    loadPracticeCatalog().then(({ subjects: savedSubjects, bankSubjects = [] }) => {
      if (!active) return;
      const merged = mergeSubjects(
        savedSubjects,
        SUBJECT_PRESETS.map((name) => ({ name, topics: [] })),
        bankSubjects,
      );
      setSubjects(merged);
      setSelectedSubject(merged[0]?.name || "");
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "We couldn't load the subject catalog.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  async function persist(nextSubjects, message) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const { subjects: savedSubjects } = await savePracticeCatalog(nextSubjects);
      const merged = mergeSubjects(nextSubjects, savedSubjects);
      setSubjects(merged);
      setNotice(message);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "We couldn't save the subject catalog.");
    } finally {
      setSaving(false);
    }
  }

  function addNewSubject(event) {
    event.preventDefault();
    try {
      const next = addSubject(subjects, subjectName);
      setSelectedSubject(subjectName.trim());
      setSubjectName("");
      void persist(next, "Subject saved.");
    } catch (reason) {
      setError(reason.message);
    }
  }

  function addNewTopic(event) {
    event.preventDefault();
    try {
      const next = addTopic(subjects, selectedSubject, topicName);
      setTopicName("");
      void persist(next, "Topic saved.");
    } catch (reason) {
      setError(reason.message);
    }
  }

  const reorderSubject = (index, offset) =>
    void persist(moveSubject(subjects, index, offset), "Subject order saved.");
  const reorderTopic = (index, offset) =>
    void persist(moveTopic(subjects, selectedSubject, index, offset), "Topic order saved.");
  const currentSubject = subjects.find((subject) => subject.name === selectedSubject);

  return (
    <section className="glass practice-manager-panel" aria-label="Manage practice subjects and topics">
      <div className="practice-manager-heading">
        <div>
          <h2>Manage subjects and topics</h2>
          <p>Add subjects or topics manually and arrange their order.</p>
        </div>
        {saving && <span role="status">Saving…</span>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="practice-catalog-notice" role="status">{notice}</p>}
      {loading ? <p role="status">Loading subjects…</p> : (
        <div className="practice-catalog-layout">
          <section className="practice-subject-panel" aria-label="Subjects">
            <div className="practice-subject-list">
              {subjects.map((subject, index) => (
                <div key={subject.name} className="practice-subject-item">
                  <button type="button" className="practice-subject-button"
                    aria-pressed={selectedSubject === subject.name} onClick={() => setSelectedSubject(subject.name)}>
                    <span>{subject.name}</span><small>{subject.topics.length}</small>
                  </button>
                  <div className="practice-subject-order">
                    <button className="icon" type="button" disabled={saving || index === 0}
                      onClick={() => reorderSubject(index, -1)} aria-label={`Move ${subject.name} up`}><ArrowUp size={16}/></button>
                    <button className="icon" type="button" disabled={saving || index === subjects.length - 1}
                      onClick={() => reorderSubject(index, 1)} aria-label={`Move ${subject.name} down`}><ArrowDown size={16}/></button>
                  </div>
                </div>
              ))}
            </div>
            <form className="practice-add-form" onSubmit={addNewSubject}>
              <label htmlFor="practice-new-subject">Add subject</label>
              <div className="practice-form-row">
                <input id="practice-new-subject" value={subjectName} maxLength={80}
                  onChange={(event) => setSubjectName(event.target.value)} placeholder="Subject name"/>
                <button className="icon" type="submit" disabled={saving} aria-label="Add subject"><Plus size={19}/></button>
              </div>
            </form>
          </section>
          <section className="practice-topic-panel" aria-label={currentSubject ? `${currentSubject.name} topics` : "Topics"}>
            {currentSubject ? <>
              <div className="practice-topic-heading">
                <div><span className="subjects-eyebrow">Selected subject</span><h2>{currentSubject.name}</h2></div>
                <span className="subjects-count"><strong>{currentSubject.topics.length}</strong> topics</span>
              </div>
              <form className="practice-add-form practice-add-topic" onSubmit={addNewTopic}>
                <label htmlFor="practice-new-topic">Add topic</label>
                <div className="practice-form-row">
                  <input id="practice-new-topic" value={topicName} maxLength={100}
                    onChange={(event) => setTopicName(event.target.value)} placeholder="Topic name"/>
                  <button className="primary" type="submit" disabled={saving}><Plus size={18}/> Add</button>
                </div>
              </form>
              {currentSubject.topics.length ? (
                <ol className="practice-topic-list">
                  {currentSubject.topics.map((topic, index) => (
                    <li key={`${topic.toLocaleLowerCase()}-${index}`}>
                      <span className="practice-topic-number">{String(index + 1).padStart(2, "0")}</span>
                      <span className="practice-topic-name">{topic}</span>
                      <div className="practice-topic-order">
                        <button className="icon" type="button" disabled={saving || index === 0}
                          onClick={() => reorderTopic(index, -1)} aria-label={`Move ${topic} up`}><ArrowUp size={17}/></button>
                        <button className="icon" type="button" disabled={saving || index === currentSubject.topics.length - 1}
                          onClick={() => reorderTopic(index, 1)} aria-label={`Move ${topic} down`}><ArrowDown size={17}/></button>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : <p className="practice-topic-empty">No topics yet. Add one above.</p>}
            </> : <p className="practice-topic-empty">Add a subject to get started.</p>}
          </section>
        </div>
      )}
    </section>
  );
}
