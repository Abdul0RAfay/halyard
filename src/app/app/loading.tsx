export default function Loading() {
  return (
    <div>
      <div className="loading-line" />
      <div className="loading-line" style={{ width: 280 }} />
      <p className="muted">Loading…</p>
    </div>
  );
}
