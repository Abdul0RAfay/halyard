"use client";

import { Bar, BarChart, ResponsiveContainer, XAxis, YAxis } from "recharts";

export function StageBars({ rows }: { rows: Array<{ stage: string; count: number }> }) {
  if (rows.every((row) => row.count === 0)) return <p className="muted small">No leads in this workspace yet.</p>;
  return (
    <div style={{ width: "100%", height: 180 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <XAxis dataKey="stage" tick={{ fontSize: 12, fill: "#5f5a53" }} axisLine={false} tickLine={false} />
          <YAxis allowDecimals={false} width={28} tick={{ fontSize: 12, fill: "#5f5a53" }} axisLine={false} tickLine={false} />
          <Bar dataKey="count" fill="#1e3a5f" radius={0} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
