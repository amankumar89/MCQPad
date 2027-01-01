import examStages from "../../../data/exam-stages.json";
import { TailwindElement } from '../../shared/styles/tailwindComponents.js'

export function ExamStages({ onHome }) {
  return (
    <main className="wrap">
      <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
        <h1>Exam Stages</h1>
        <button className="link" type="button" onClick={onHome}>Home</button>
      </TailwindElement>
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
