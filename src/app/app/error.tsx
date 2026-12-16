"use client";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="empty">
      <strong style={{ color: "var(--color-ink)" }}>This page didn’t load</strong>
      <p>The workspace data could not be read. Try again, or come back after the database is reachable.</p>
      <button className="btn" type="button" onClick={reset}>Try again</button>
    </div>
  );
}
