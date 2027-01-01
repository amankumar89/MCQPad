import { Loader as LoaderIcon } from "lucide-react";

export function Loader({
  size = "medium",
  color = "var(--accent)",
  label = "Loading",
  fullPage = false,
}) {
  const content = (
    <span
      className={`loader loader-${size}`}
      role="status"
      aria-label={label}
      style={{ "--loader-color": color }}
    >
      <LoaderIcon className="loader-spinner" aria-hidden="true" />
      <span className="loader-label">{label}</span>
    </span>
  );

  return fullPage ? <div className="loader-full-page" aria-busy="true">{content}</div> : content;
}
