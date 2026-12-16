import Link from "next/link";
import mongoose from "mongoose";
import { LEAD_STAGES } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { requireWorkspace } from "@/lib/server/session";
import { Lead } from "@/lib/server/models";
import { LeadsTable } from "@/components/leads-table";
import { PageHead } from "@/components/ui";

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ stage?: string }> }) {
  const { stage } = await searchParams;
  const current = LEAD_STAGES.includes(stage as typeof LEAD_STAGES[number]) ? stage! : "all";
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const leads = await Lead.find({
    workspaceId: user.workspaceId,
    ...(current === "all" ? {} : { stage: current }),
  }).sort({ createdAt: -1 }).limit(200).lean();
  const counts = await Lead.aggregate<{ _id: string; n: number }>([
    { $match: { workspaceId: new mongoose.Types.ObjectId(user.workspaceId) } },
    { $group: { _id: "$stage", n: { $sum: 1 } } },
  ]);
  const countOf = new Map(counts.map((row) => [String(row._id), row.n]));

  return (
    <div>
      <PageHead title="Leads" text="A table, with the stage counts above it. Dragging cards lives somewhere else." />
      <div className="filters">
        <Link href="/app/leads" aria-current={current === "all" ? "page" : undefined}>All</Link>
        {LEAD_STAGES.map((item) => (
          <Link key={item} href={`/app/leads?stage=${item}`} aria-current={current === item ? "page" : undefined}>
            {item} <span className="nums">{countOf.get(item) ?? 0}</span>
          </Link>
        ))}
      </div>
      <LeadsTable
        rows={leads.map((lead) => ({
          id: String(lead._id),
          name: lead.name,
          company: lead.company || "—",
          email: lead.email,
          stage: lead.stage,
          score: lead.score,
          source: lead.source || "—",
          when: formatWhen(lead.createdAt, workspace.timezone),
        }))}
      />
    </div>
  );
}
