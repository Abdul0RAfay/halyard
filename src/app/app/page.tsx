import Link from "next/link";
import mongoose from "mongoose";
import { LEAD_STAGES } from "@/lib/constants";
import { zonedParts, zonedTimeToUtc } from "@/lib/engine/schedule";
import { connectDB } from "@/lib/db";
import { formatWhen, percent } from "@/lib/format";
import { requireWorkspace } from "@/lib/server/session";
import { Conversation, EmailMessage, Lead, Run, Workflow } from "@/lib/server/models";
import { StageBars } from "@/components/bars";
import { Empty, PageHead, Pill } from "@/components/ui";

function startOfToday(timeZone: string): Date {
  const parts = zonedParts(new Date(), timeZone);
  return zonedTimeToUtc({ year: parts.year, month: parts.month, day: parts.day, hour: 0, minute: 0 }, timeZone);
}

export default async function OverviewPage() {
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const since = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000);
  const today = startOfToday(workspace.timezone);
  const scope = { workspaceId: user.workspaceId };
  const [runsToday, succeeded, failed, openConversations, newLeads, unread, recent, attention, stageRows] = await Promise.all([
    Run.countDocuments({ ...scope, isTest: false, startedAt: { $gte: today } }),
    Run.countDocuments({ ...scope, isTest: false, status: "succeeded", startedAt: { $gte: since } }),
    Run.countDocuments({ ...scope, isTest: false, status: "failed", startedAt: { $gte: since } }),
    Conversation.countDocuments({ ...scope, status: "Open" }),
    Lead.countDocuments({ ...scope, stage: "New" }),
    EmailMessage.countDocuments({ ...scope, reviewed: false }),
    Run.find({ ...scope }).sort({ startedAt: -1 }).limit(8).lean(),
    Workflow.find({ ...scope, deletedAt: null, lastRunStatus: "failed" }).select("name lastRunAt").lean(),
    Lead.aggregate<{ _id: string; n: number }>([
      { $match: { workspaceId: new mongoose.Types.ObjectId(user.workspaceId) } },
      { $group: { _id: "$stage", n: { $sum: 1 } } },
    ]),
  ]);

  const counts = new Map(stageRows.map((row) => [row._id, row.n]));
  const bars = LEAD_STAGES.map((stage) => ({ stage, count: counts.get(stage) ?? 0 }));

  return (
    <div>
      <PageHead title="Overview" text={`${workspace.name} · ${workspace.timezone} · ${workspace.plan}`} />
      <div className="stats">
        <div className="stat"><b className="nums">{runsToday}</b><span>Runs today</span></div>
        <div className="stat"><b className="nums">{percent(succeeded, succeeded + failed)}</b><span>Success, 14 days</span></div>
        <div className="stat"><b className="nums">{openConversations}</b><span>Open conversations</span></div>
        <div className="stat"><b className="nums">{newLeads}</b><span>New leads</span></div>
        <div className="stat"><b className="nums">{unread}</b><span>Unread email</span></div>
      </div>
      <div className="split">
        <section className="panel pad">
          <h2>Recent runs</h2>
          {recent.length === 0 ? <Empty title="No runs yet" text="Publish a workflow and use Run now, or submit a form." href="/app/workflows" action="Workflows" /> : (
            <table className="data">
              <thead><tr><th>Workflow</th><th>Status</th><th>When</th></tr></thead>
              <tbody>
                {recent.map((run) => (
                  <tr key={String(run._id)}>
                    <td><Link href={`/app/runs/${String(run._id)}`}>{run.workflowName}</Link></td>
                    <td><Pill value={run.status} /></td>
                    <td className="nums small">{formatWhen(run.startedAt, workspace.timezone)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <section className="stack">
          <div className="panel pad">
            <h2>Leads by stage</h2>
            <StageBars rows={bars} />
          </div>
          <div className="panel pad">
            <h2>Needs a look</h2>
            {attention.length === 0 ? <p className="muted small">No workflow has a failed last run.</p> : (
              <ul>
                {attention.map((workflow) => (
                  <li key={String(workflow._id)}>
                    <Link href={`/app/workflows/${String(workflow._id)}`}>{workflow.name}</Link>
                    <span className="muted small"> · last run failed {formatWhen(workflow.lastRunAt, workspace.timezone)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

