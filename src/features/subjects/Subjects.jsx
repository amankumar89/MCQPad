import subjects from "../../../data/subjects.json";

export function Subjects({ onHome }) {
  return (
    <main className="wrap">
      <div className="screen-heading flex items-center justify-between gap-2">
        <h1>Subjects</h1>
        <button className="link" type="button" onClick={onHome}>Home</button>
      </div>
      <section className="glass" aria-label="Available subjects" style={{padding:"20px"}}>
        <div className="syllabus-subjects">
          {subjects.map((subject) => (
            <div className="syllabus-subject" key={subject}>
              <span>{subject}</span>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
