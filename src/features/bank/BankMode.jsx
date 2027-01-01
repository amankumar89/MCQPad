import {Library} from "./components/Library.jsx";
import {PracticeCatalogManager} from "../practiceCatalog/PracticeCatalogManager.jsx";
import { TailwindElement } from '../../shared/styles/tailwindComponents.js'

export function BankMode({onBack}) {
  return (
    <main className="wrap bank-page">
      <TailwindElement as="div" $variant="flexCenterBetweenGap2" className="screen-heading">
        <h1>Upload</h1>
        <button className="link" onClick={onBack}>Home</button>
      </TailwindElement>
      <Library/>
      <PracticeCatalogManager/>
    </main>
  );
}
