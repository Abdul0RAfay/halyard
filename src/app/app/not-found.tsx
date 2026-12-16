import Link from "next/link";

export default function AppNotFound() {
  return (
    <div className="empty">
      <strong style={{ color: "var(--color-ink)" }}>Not in this workspace</strong>
      <p>That record is missing, or it belongs to another workspace.</p>
      <Link className="btn" href="/app">Back to overview</Link>
    </div>
  );
}
