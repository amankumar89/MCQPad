import { useMemo, useState } from "react";
import {
  BookOpen,
  ChevronDown,
  CircleAlert,
  LayoutGrid,
  List,
  Search,
  X,
} from "lucide-react";
import { listBanks, userMessage } from "../bank/services/banksApi.js";
import {
  ELECTRONICS_ALLIED_TOPICS,
  EXAM_FILTERS,
  RRB_EXAMS,
} from "../../data/rrbSyllabus.js";

function SubjectButton({ exam, stage, subject, onSelect, disabled }) {
  return (
    <button
      className={`syllabus-subject${subject.electronics ? " electronics" : ""}`}
      type="button"
      disabled={disabled}
      onClick={() => onSelect(exam, stage, subject)}
      aria-label={`Practice subject: ${subject.name}`}
    >
      <span>{subject.name}</span>
      {Number.isInteger(subject.questions) && (
        <span className="syllabus-question-count">{subject.questions} Qs</span>
      )}
      <span className="syllabus-practice-label">Practice</span>
    </button>
  );
}

function ElectronicsTopics({
  exam,
  stage,
  subject,
  onSelect,
  searchQuery = "",
  disabled,
}) {
  const matchingTopics = searchQuery
    ? ELECTRONICS_ALLIED_TOPICS.filter((topic) =>
      topic.toLocaleLowerCase().includes(searchQuery),
    )
    : [];
  const topics = matchingTopics.length ? matchingTopics : ELECTRONICS_ALLIED_TOPICS;
  return (
    <details className="syllabus-electronics" open={matchingTopics.length > 0}>
      <summary>
        <span>{subject.name}</span>
        <span className="syllabus-electronics-count">
          {ELECTRONICS_ALLIED_TOPICS.length} topics
        </span>
        <ChevronDown size={17} aria-hidden="true" />
      </summary>
      <div className="syllabus-topic-list">
        {topics.map((topic) => (
          <button
            type="button"
            key={topic}
            disabled={disabled}
            onClick={() => onSelect(exam, stage, subject, topic)}
          >
            {topic}
          </button>
        ))}
      </div>
    </details>
  );
}

function StageCard({ exam, stage, onSelect, searchQuery, disabled }) {
  return (
    <section className="syllabus-stage" aria-label={`${stage.name} stage`}>
      <header className="syllabus-stage-heading">
        <div>
          <h3>{stage.name}</h3>
          {stage.label && <span className="syllabus-stage-label">{stage.label}</span>}
        </div>
        <span className="syllabus-stage-details">{stage.details}</span>
      </header>
      <div className="syllabus-subjects">
        {stage.subjects.map((subject) => (
          <SubjectButton
            key={subject.id}
            exam={exam}
            stage={stage}
            subject={subject}
            onSelect={onSelect}
            disabled={disabled}
          />
        ))}
      </div>
      <p className={`syllabus-marking${stage.negativeMarking === false ? " no-marking" : ""}`}>
        <span aria-hidden="true" />
        {stage.negativeMarking === false
          ? "No negative marking"
          : "1/3rd negative marking per incorrect answer"}
      </p>
      {stage.subjects.filter((subject) => subject.electronics).map((subject) => (
        <ElectronicsTopics
          key={subject.id}
          exam={exam}
          stage={stage}
          subject={subject}
          onSelect={onSelect}
          searchQuery={searchQuery}
          disabled={disabled}
        />
      ))}
    </section>
  );
}

function ExamCard({ exam, onSelect, searchQuery, disabled }) {
  return (
    <article className="syllabus-exam-card">
      <header className="syllabus-exam-heading">
        <div>
          <h2>{exam.name}</h2>
          <p>{exam.subtitle}</p>
        </div>
        <span>{exam.stages.length} {exam.stages.length === 1 ? "stage" : "stages"}</span>
      </header>
      <div className="syllabus-stage-list">
        {exam.stages.map((stage) => (
          <StageCard
            key={stage.id}
            exam={exam}
            stage={stage}
            onSelect={onSelect}
            searchQuery={searchQuery}
            disabled={disabled}
          />
        ))}
      </div>
    </article>
  );
}

function MasterTable({ exams, onSelect, searchQuery, disabled }) {
  return (
    <div className="syllabus-table-scroll">
      <table className="syllabus-table">
        <thead>
          <tr>
            <th scope="col">Exam</th>
            <th scope="col">Stage</th>
            <th scope="col">Subjects</th>
            <th scope="col">Questions &amp; duration</th>
          </tr>
        </thead>
        <tbody>
          {exams.flatMap((exam) =>
            exam.stages.map((stage, index) => (
              <tr key={`${exam.id}-${stage.id}`}>
                {index === 0 && (
                  <th scope="rowgroup" rowSpan={exam.stages.length}>
                    <strong>{exam.name}</strong>
                    <span>{exam.subtitle}</span>
                  </th>
                )}
                <td>
                  <strong>{stage.name}</strong>
                  {stage.label && <span className="syllabus-stage-label">{stage.label}</span>}
                </td>
                <td>
                  <div className="syllabus-table-subjects">
                    {stage.subjects.map((subject) => (
                      <SubjectButton
                        key={subject.id}
                        exam={exam}
                        stage={stage}
                        subject={subject}
                        onSelect={onSelect}
                        disabled={disabled}
                      />
                    ))}
                  </div>
                  {stage.subjects.some((subject) => subject.electronics) && (
                    <details
                      className="syllabus-electronics syllabus-table-electronics"
                      open={searchQuery && ELECTRONICS_ALLIED_TOPICS.some((topic) =>
                        topic.toLocaleLowerCase().includes(searchQuery),
                      )}
                    >
                      <summary>
                        Electronics &amp; Allied topics
                        <ChevronDown size={17} aria-hidden="true" />
                      </summary>
                      <ul>
                        {ELECTRONICS_ALLIED_TOPICS
                          .filter((topic) =>
                            !searchQuery || !ELECTRONICS_ALLIED_TOPICS.some((item) =>
                              item.toLocaleLowerCase().includes(searchQuery),
                            ) || topic.toLocaleLowerCase().includes(searchQuery),
                          )
                          .map((topic) => <li key={topic}>{topic}</li>)}
                      </ul>
                    </details>
                  )}
                </td>
                <td>
                  <strong>{stage.details}</strong>
                  <span className={stage.negativeMarking === false ? "no-marking" : ""}>
                    {stage.negativeMarking === false
                      ? "No negative marking"
                      : "1/3rd negative marking"}
                  </span>
                </td>
              </tr>
            )),
          )}
        </tbody>
      </table>
    </div>
  );
}

export function Syllabus({ onHome, onPractice }) {
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [view, setView] = useState("cards");
  const [notice, setNotice] = useState(null);
  const [checkingSubject, setCheckingSubject] = useState("");
  const visibleExams = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return RRB_EXAMS.flatMap((exam) => {
      if (filter !== "all" && exam.id !== filter) return [];
      if (!query || `${exam.name} ${exam.subtitle}`.toLocaleLowerCase().includes(query))
        return [exam];
      const stages = exam.stages.flatMap((stage) => {
        if (`${stage.name} ${stage.label || ""} ${stage.details}`.toLocaleLowerCase().includes(query))
          return [stage];
        const subjects = stage.subjects.filter((subject) =>
          `${subject.name} ${subject.note || ""}`.toLocaleLowerCase().includes(query) ||
          (subject.electronics && ELECTRONICS_ALLIED_TOPICS.some((topic) =>
            topic.toLocaleLowerCase().includes(query),
          )),
        );
        return subjects.length ? [{ ...stage, subjects }] : [];
      });
      return stages.length ? [{ ...exam, stages }] : [];
    });
  }, [filter, search]);

  async function selectSubject(exam, stage, subject, topic) {
    const examId = exam.id;
    const stageId = stage.bankId || stage.id;
    const subjectId = subject.bankId || subject.id;
    const prefix = `${examId}/${stageId}/${subjectId}/`;
    const subjectName = topic || subject.name;
    setNotice(null);
    setCheckingSubject(subjectName);
    try {
      const result = await listBanks();
      if (!Array.isArray(result.banks))
        throw new Error("We couldn't read the saved question banks. Please refresh and try again.");
      const paths = result.banks
        .map((bank) => bank.path)
        .filter((path) => typeof path === "string" && path.startsWith(prefix));
      if (!paths.length) {
        setNotice({
          name: subjectName,
          path: `data/${prefix}`,
          message: "No JSON question banks are available in this subject folder yet.",
        });
        return;
      }
      onPractice({
        key: prefix,
        prefix,
        paths,
        displayName: subject.name,
        topic,
      });
    } catch (reason) {
      setNotice({
        name: subjectName,
        path: `data/${prefix}`,
        message: userMessage(reason, "We couldn't check this subject's question bank."),
        error: true,
      });
    } finally {
      setCheckingSubject("");
    }
  }

  return (
    <main className="wrap syllabus-page">
      <div className="screen-heading syllabus-screen-heading">
        <div>
          <h1>Railway (RRB) Exam Syllabus</h1>
          <p>All major exam stages, subject weightage, and Electronics &amp; Allied topics.</p>
        </div>
        <button className="link" type="button" onClick={onHome}>Home</button>
      </div>

      <section className="syllabus-hero">
        <div>
          <span className="syllabus-eyebrow"><BookOpen size={15} /> Electronics &amp; Allied candidate guide</span>
          <h2>Compare the RRB exam syllabi</h2>
          <p>Browse six Railway recruitment exams, their stages, and subject-wise question counts.</p>
        </div>
        <div className="syllabus-stats" aria-label="Syllabus summary">
          <span><strong>6</strong> exams</span>
          <span><strong>1/3</strong> negative marking</span>
        </div>
        <p className="syllabus-hero-note">
          Written CBT stages carry 1/3rd negative marking per wrong answer unless noted.
          Shortlisted candidates may proceed to Document Verification (DV) and Medical Examination.
        </p>
      </section>

      <section className="syllabus-controls" aria-label="Syllabus filters">
        <label className="syllabus-search">
          <Search size={18} aria-hidden="true" />
          <span className="sr-only">Search exams, stages, subjects, and Electronics topics</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search exams, stages, subjects, or Electronics topics…"
          />
          {search && (
            <button type="button" onClick={() => setSearch("")} aria-label="Clear search">
              <X size={17} />
            </button>
          )}
        </label>
        <div className="syllabus-view-toggle" role="group" aria-label="Syllabus view">
          <button type="button" aria-pressed={view === "cards"} onClick={() => setView("cards")}>
            <LayoutGrid size={16} /> Cards
          </button>
          <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>
            <List size={16} /> Master Table
          </button>
        </div>
        <div className="syllabus-filters" role="group" aria-label="Filter by exam">
          {EXAM_FILTERS.map((option) => (
            <button
              key={option.id}
              type="button"
              aria-pressed={filter === option.id}
              onClick={() => setFilter(option.id)}
            >
              {option.label}
            </button>
          ))}
        </div>
      </section>

      {notice && (
        <aside className="syllabus-notice" role={notice.error ? "alert" : "status"}>
          <CircleAlert size={19} aria-hidden="true" />
          <div>
            <strong>{notice.error ? notice.name : `${notice.name}: no questions yet`}</strong>
            <p>{notice.message}</p>
            <code>{notice.path}</code>
          </div>
          <button type="button" className="icon" onClick={() => setNotice(null)} aria-label="Dismiss">
            <X size={18} />
          </button>
        </aside>
      )}

      <div className="syllabus-results" aria-live="polite">
        Showing {visibleExams.length} {visibleExams.length === 1 ? "exam" : "exams"}
        {checkingSubject && <span> · Checking {checkingSubject} question banks…</span>}
      </div>
      {!visibleExams.length ? (
        <section className="syllabus-empty">
          <h2>No matching exams or subjects</h2>
          <p>Try another search or select All Exams.</p>
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setFilter("all");
              setSearch("");
            }}
          >
            Reset filters
          </button>
        </section>
      ) : view === "cards" ? (
        <section className="syllabus-exam-grid" aria-label="Exam syllabi">
          {visibleExams.map((exam) => (
            <ExamCard
              key={exam.id}
              exam={exam}
              onSelect={selectSubject}
              searchQuery={search.trim().toLocaleLowerCase()}
              disabled={!!checkingSubject}
            />
          ))}
        </section>
      ) : (
        <MasterTable
          exams={visibleExams}
          onSelect={selectSubject}
          searchQuery={search.trim().toLocaleLowerCase()}
          disabled={!!checkingSubject}
        />
      )}
      <footer className="syllabus-footer">
        <p>CBT exams: 1/3rd of the marks allotted to a question are deducted for each incorrect answer.</p>
        <p>Final selection is subject to Document Verification (DV) and Medical Examination (ME), as applicable.</p>
      </footer>
    </main>
  );
}
