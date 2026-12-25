/**
 * @file Small "back" control shown on every screen except the landing page.
 *
 * Connected to: used by `ui.Page`, `pages/CustomerChat` and `pages/Login`.
 */
import { useLocation, useNavigate } from "react-router-dom";

export default function BackButton({ fallback = "/", className = "", iconOnly = false }: { fallback?: string; className?: string; iconOnly?: boolean }) {
  const navigate = useNavigate();
  const { key } = useLocation();
  // "default" means this page was opened directly, so there is no page to return to.
  const goBack = () => (key === "default" ? navigate(fallback) : navigate(-1));

  return (
    <button type="button" onClick={goBack} aria-label="Back"
      className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm ${className}`}>
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M15 5l-7 7 7 7" />
      </svg>
      {!iconOnly && "Back"}
    </button>
  );
}
