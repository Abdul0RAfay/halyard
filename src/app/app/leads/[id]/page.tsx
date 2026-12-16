import Link from "next/link";
import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireWorkspace } from "@/lib/server/session";
import { Activity, Lead, User } from "@/lib/server/models";
import { LeadEditor } from "@/components/record-forms";
import { PageHead, Pill } from "@/components/ui";

export default async function LeadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const lead = await Lead.findOne({ _id: id, workspaceId: user.workspaceId }).lean();
  if (!lead) notFound();
  const [people, activity] = await Promise.all([
    User.find({ workspaceId: user.workspaceId }).select("name").lean(),
    Activity.find({ workspaceId: user.workspaceId, entityType: "lead", entityId: String(lead._id) }).sort({ createdAt: -1 }).limit(30).lean(),
  ]);
  const owner = people.find((person) => String(person._id) === String(lead.ownerId));

  return (
    <div className="split">
      <div>
        <PageHead title={lead.name} text={`${lead.company || "No company"} · ${lead.email}`}>
          <Pill value={lead.stage} />
        </PageHead>
        <p className="small muted">Score {lead.score} · {lead.source || "unknown source"} · owner {owner?.name ?? "unassigned"}</p>
        {lead.phone ? <p className="small">{lead.phone}</p> : null}
        <div className="panel pad"><p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{lead.message || "No note on the record."}</p></div>
        {lead.createdByRunId ? <p><Link href={`/app/runs/${lead.createdByRunId}`}>Opened by a run</Link></p> : null}
        <h2>Activity</h2>
        {activity.length === 0 ? <p className="muted">No notes or stage changes yet.</p> : (
          <ul>
            {activity.map((item) => (
              <li key={String(item._id)}>
                <span className="small faint">{formatWhen(item.createdAt, workspace.timezone)} · {item.actorName}</span>
                <div>{item.detail}</div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {can(user.role, "queue.write") ? (
        <LeadEditor
          id={String(lead._id)}
          stage={lead.stage}
          ownerId={lead.ownerId ? String(lead.ownerId) : ""}
          people={people.map((person) => ({ id: String(person._id), name: person.name }))}
        />
      ) : <p className="muted">Viewers can read this lead. Stage changes are limited to operators and owners.</p>}
    </div>
  );
}
