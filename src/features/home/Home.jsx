import { ClipboardList, Library, ListChecks, GraduationCap, History, NotebookPen } from "lucide-react";

function ModeCard({ icon: Icon, title, description, metadata, onClick }) {
  return (
    <button className="glass home-card" type="button" onClick={onClick}>
      <Icon className="home-card-icon" size={25} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{description}</p>
      {metadata && <span className="home-card-meta">{metadata}</span>}
    </button>
  );
}

export function Home({
  onOmrSheet, onPracticeCatalog, onNotes, onUploadQuestion, onHistory, onSubjects, onStages, onSyllabus,
}) {
  return (
    <main className="wrap home-page">
      <div className="home-heading">
        <h1>Choose a mode</h1>
        <p>Pick up where you left off or start practicing.</p>
      </div>
      <div className="home-cards">
        <ModeCard
          icon={Library}
          title="Practice"
          description="Browse existing subjects and their topics."
          onClick={onPracticeCatalog}
        />
        <ModeCard
          icon={NotebookPen}
          title="Notes"
          description="Browse notes by subject."
          onClick={onNotes}
        />
        <ModeCard
          icon={ClipboardList}
          title="OMR Sheet"
          description="Practice with an answer sheet and grade your answers."
          onClick={onOmrSheet}
        />
        <ModeCard
          icon={History}
          title="Attempt History"
          description="View and reopen saved attempts."
          onClick={onHistory}
        />
        <ModeCard
          icon={Library}
          title="Subjects"
          description="Browse the available subjects."
          onClick={onSubjects}
        />
        <ModeCard
          icon={ListChecks}
          title="Exam Stages"
          description="View available exams and their stages."
          onClick={onStages}
        />
        <ModeCard
          icon={GraduationCap}
          title="Syllabus"
          description="Compare stages and subject-wise topics across six RRB exams."
          onClick={onSyllabus}
        />
        <ModeCard
          icon={Library}
          title="Upload"
          description="Add subjects and topics or upload question banks."
          onClick={onUploadQuestion}
        />
      </div>
    </main>
  );
}
