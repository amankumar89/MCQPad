import { localizedText } from "../model.js";

export function BankText({ value, language, className = "" }) {
  const text = localizedText(value, language);
  if (!text || !text.trim()) return null;
  return <span className={`bank-text ${className}`}>{text}</span>;
}
