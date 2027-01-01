import {Library} from "./components/Library.jsx";

export function BankMode({onBack}) {
  return (
    <main className="wrap bank-page">
      <div className="screen-heading flex items-center justify-between gap-2">
        <h1>Upload Question</h1>
        <button className="link" onClick={onBack}>Home</button>
      </div>
      <Library/>
    </main>
  );
}
