import examStages from "../../../data/exam-stages.json";

export function ExamStages({ onHome }) {
  return (
    <main className="wrap">
      <div className="screen-heading flex items-center justify-between gap-2">
        <h1>Exam Stages</h1>
        <button className="link" type="button" onClick={onHome}>Home</button>
      </div>
      <section className="syllabus-exam-grid" aria-label="Exams and stages">
        {Object.entries(examStages).map(([exam, stages]) => (
          <article className="syllabus-exam-card" key={exam}>
            <header className="syllabus-exam-heading">
              <div><h2>{exam}</h2></div>
              <span>{stages.length} {stages.length === 1 ? "stage" : "stages"}</span>
            </header>
            <div className="syllabus-subjects">
              {stages.map((stage) => (
                <div className="syllabus-subject" key={stage}>
                  <span>{stage}</span>
                </div>
              ))}
            </div>
          </article>
        ))}
      </section>
    </main>
  );
}
