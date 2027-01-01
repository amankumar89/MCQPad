import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Trash2, X } from "lucide-react";
import { addSubject, addTopic, addTopics, mergeSubjects, moveSubject, moveTopic, parseMultipleTopicNames, removeSubject, removeTopic } from "./model.js";
import { loadPracticeCatalog, savePracticeCatalog } from "./services/practiceCatalogApi.js";
import { TailwindElement } from '../../shared/styles/tailwindComponents.js'
import { Loader } from "../../shared/Loader.jsx";

export function PracticeCatalogManager() {
  const [subjects, setSubjects] = useState([]);
  const [bankSubjects, setBankSubjects] = useState([]);
  const [selectedSubject, setSelectedSubject] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [topicName, setTopicName] = useState("");
  const [topicMode, setTopicMode] = useState("single");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pendingDelete, setPendingDelete] = useState(null);
  const deleteDialog = useRef(null);

  useEffect(() => {
    let active = true;
    loadPracticeCatalog().then(({ subjects: savedSubjects, presets = [], bankSubjects: savedBankSubjects = [] }) => {
      if (!active) return;
      const merged = mergeSubjects(savedSubjects, presets.map((name) => ({ name, topics: [] })), savedBankSubjects);
      setSubjects(merged);
      setBankSubjects(savedBankSubjects);
      setSelectedSubject(merged[0]?.name || "");
    }).catch((reason) => {
      if (active) setError(reason instanceof Error ? reason.message : "We couldn't load the subject catalog.");
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const dialog = deleteDialog.current;
    if (!dialog) return;
    if (pendingDelete && !dialog.open) dialog.showModal();
    else if (!pendingDelete && dialog.open) dialog.close();
  }, [pendingDelete]);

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
    setError("");
    setNotice("");
    try {
      if (topicMode === "single") {
        const next = addTopic(subjects, selectedSubject, topicName);
        setTopicName("");
        void persist(next, "Topic saved.");
        return;
      }
      const importedTopics = parseMultipleTopicNames(topicName);
      const currentSubject = subjects.find((subject) => subject.name === selectedSubject);
      const next = addTopics(subjects, selectedSubject, importedTopics);
      const addedCount = next.find((subject) => subject.name === selectedSubject).topics.length -
        currentSubject.topics.length;
      const duplicates = importedTopics.length - addedCount;
      setTopicName("");
      if (!addedCount) {
        setNotice("All entered topics already exist in this subject.");
        setError("");
        return;
      }
      void persist(next, `Added ${addedCount} topic${addedCount === 1 ? "" : "s"}${duplicates ? `; skipped ${duplicates} duplicate${duplicates === 1 ? "" : "s"}` : ""}.`);
    } catch (reason) {
      setError(reason.message);
    }
  }

  const reorderSubject = (index, offset) =>
    void persist(moveSubject(subjects, index, offset), "Subject order saved.");
  const reorderTopic = (index, offset) =>
    void persist(moveTopic(subjects, selectedSubject, index, offset), "Topic order saved.");
  const currentSubject = subjects.find((subject) => subject.name === selectedSubject);
  const findBankSubject = (name) =>
    bankSubjects.find((subject) => subject.name.toLocaleLowerCase() === name.toLocaleLowerCase());
  const subjectHasQuestions = (name) => !!findBankSubject(name)?.topics.length;
  const topicHasQuestions = (subjectName, topicName) =>
    !!findBankSubject(subjectName)?.topics.some((topic) =>
      topic.toLocaleLowerCase() === topicName.toLocaleLowerCase());

  function confirmDelete() {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    if (target.type === "subject") {
      const remaining = removeSubject(subjects, target.subjectName);
      setSelectedSubject(remaining[0]?.name || "");
      setTopicName("");
      void persist(remaining, `Deleted ${target.subjectName}.`);
    } else {
      void persist(
        removeTopic(subjects, target.subjectName, target.topicName),
        `Deleted ${target.topicName}.`,
      );
    }
  }

  return (
    <section className="glass practice-manager-panel" aria-label="Manage practice subjects and topics">
      <div className="practice-manager-heading">
        <div>
          <h2>Manage subjects and topics</h2>
          <p>Add subjects or topics manually and arrange their order.</p>
        </div>
      </div>
      {saving && <Loader size="small" label="Saving…" />}
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p className="practice-catalog-notice" role="status">{notice}</p>}
      {loading ? <Loader label="Loading subjects…" /> : (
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
                    <button className="icon danger-action" type="button" disabled={saving || subjectHasQuestions(subject.name)}
                      title={subjectHasQuestions(subject.name) ? "Can't delete a subject with saved questions." : `Delete ${subject.name}`}
                      onClick={() => setPendingDelete({ type: "subject", subjectName: subject.name })}
                      aria-label={subjectHasQuestions(subject.name)
                        ? `Can't delete ${subject.name}; it has saved questions`
                        : `Delete subject ${subject.name}`}><Trash2 size={16}/></button>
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
                <fieldset className="practice-topic-mode">
                  <legend>Add topics</legend>
                  <label>
                    <input type="radio" name="practice-topic-mode" value="single"
                      checked={topicMode === "single"} onChange={() => setTopicMode("single")}/>
                    Single
                  </label>
                  <label>
                    <input type="radio" name="practice-topic-mode" value="multiple"
                      checked={topicMode === "multiple"} onChange={() => setTopicMode("multiple")}/>
                    Multiple
                  </label>
                </fieldset>
                <label htmlFor="practice-new-topic">{topicMode === "single" ? "Topic name" : "Topic names"}</label>
                <div className="practice-form-row">
                  <input id="practice-new-topic" value={topicName}
                    maxLength={topicMode === "single" ? 100 : 2000}
                    onChange={(event) => setTopicName(event.target.value)}
                    placeholder={topicMode === "single" ? "Topic name" : "Algebra, Geometry, Number System"}/>
                  <button className="primary" type="submit" disabled={saving}><Plus size={18}/> Add</button>
                </div>
                {topicMode === "multiple" && <p className="practice-topic-format">Enter at least two topic names separated by commas.</p>}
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
                        <button className="icon danger-action" type="button" disabled={saving || topicHasQuestions(currentSubject.name, topic)}
                          title={topicHasQuestions(currentSubject.name, topic) ? "Can't delete a topic with saved questions." : `Delete ${topic}`}
                          onClick={() => setPendingDelete({
                            type: "topic",
                            subjectName: currentSubject.name,
                            topicName: topic,
                          })}
                          aria-label={topicHasQuestions(currentSubject.name, topic)
                            ? `Can't delete ${topic}; it has saved questions`
                            : `Delete topic ${topic}`}><Trash2 size={16}/></button>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : <p className="practice-topic-empty">No topics yet. Add one above.</p>}
            </> : <p className="practice-topic-empty">Add a subject to get started.</p>}
          </section>
        </div>
      )}
      <dialog ref={deleteDialog} className="practice-delete-dialog" aria-labelledby="delete-topic-title"
        onCancel={() => setPendingDelete(null)} onClose={() => setPendingDelete(null)}>
        {pendingDelete && <div className="modal-inner">
          <TailwindElement as="div" $variant="flexCenterBetweenGap2">
            <h2 id="delete-topic-title">{pendingDelete.type === "subject" ? "Delete subject?" : "Delete topic?"}</h2>
            <button className="icon" type="button" onClick={() => setPendingDelete(null)} aria-label="Close">
              <X size={20}/>
            </button>
          </TailwindElement>
          <p>
            {pendingDelete.type === "subject"
              ? `Delete ${pendingDelete.subjectName} and all its manually managed topics?`
              : `Delete ${pendingDelete.topicName} from ${pendingDelete.subjectName}?`}
          </p>
          <TailwindElement as="div" $variant="flexEndGap3">
            <button className="secondary" type="button" onClick={() => setPendingDelete(null)}>Cancel</button>
            <button className="primary danger-action practice-delete-confirm" type="button" disabled={saving} onClick={confirmDelete}>
              Delete
            </button>
          </TailwindElement>
        </div>}
      </dialog>
    </section>
  );
}
