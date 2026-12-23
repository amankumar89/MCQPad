import { BookOpen, ClipboardList, GraduationCap, RotateCcw } from "lucide-react";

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

export function Home({ resume, onResume, onQuestionBank, onOmrSheet, onSyllabus }) {
  return (
    <main className="wrap home-page">
      <div className="home-heading">
        <h1>Choose a mode</h1>
        <p>Pick up where you left off or start practicing.</p>
      </div>
      <div className="home-cards">
        {resume && (
          <ModeCard
            icon={RotateCcw}
            title="Resume Attempt"
            description={resume.title}
            metadata={[resume.progress, resume.detail].filter(Boolean).join(" · ")}
            onClick={onResume}
          />
        )}
        <ModeCard
          icon={BookOpen}
          title="Question Bank"
          description="Upload a JSON bank or choose a saved bank, then select subjects and topics."
          onClick={onQuestionBank}
        />
        <ModeCard
          icon={ClipboardList}
          title="OMR Sheet"
          description="Practice with an answer sheet and grade your answers."
          onClick={onOmrSheet}
        />
        <ModeCard
          icon={GraduationCap}
          title="Syllabus"
          description="Compare stages and subject-wise topics across six RRB exams."
          onClick={onSyllabus}
        />
      </div>
    </main>
  );
}
