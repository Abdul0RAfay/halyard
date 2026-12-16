import Link from "next/link";
import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { LEAD_STAGES } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import type { ReportData } from "@/lib/server/report";
import { requireWorkspace } from "@/lib/server/session";
import { Report } from "@/lib/server/models";
import { StageBars } from "@/components/bars";
import { PageHead } from "@/components/ui";

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const report = await Report.findOne({ _id: id, workspaceId: user.workspaceId }).lean();
  if (!report) notFound();
  const data = report.data as ReportData;
  const bars = LEAD_STAGES.map((stage) => ({ stage, count: data.leadsByStage?.[stage] ?? 0 }));

  return (
    <div>
      <PageHead title={report.title} text={`${formatWhen(report.periodStart, workspace.timezone)} – ${formatWhen(report.periodEnd, workspace.timezone)}`}>
        <a className="btn" href={`/api/reports/${id}/csv`}>Export CSV</a>
      </PageHead>
      <p>{report.summary}</p>
      <div className="stats">
        <div className="stat"><b className="nums">{data.leadsCreated ?? 0}</b><span>Leads in the week</span></div>
        <div className="stat"><b className="nums">{data.conversationsOpened ?? 0}</b><span>Conversations opened</span></div>
        <div className="stat"><b className="nums">{data.conversationsWaiting ?? 0}</b><span>Still waiting</span></div>
        <div className="stat"><b className="nums">{data.runsSucceeded ?? 0}</b><span>Runs succeeded</span></div>
        <div className="stat"><b className="nums">{data.runsFailed ?? 0}</b><span>Runs failed</span></div>
      </div>
      <div className="split">
        <div className="panel pad">
          <h2>Pipeline, all current leads</h2>
          <StageBars rows={bars} />
        </div>
        <div className="panel pad">
          <h2>Email in the week</h2>
          <ul>
            {Object.entries(data.emails ?? {}).length === 0 ? <li className="muted">None recorded.</li> : Object.entries(data.emails).map(([category, count]) => (
              <li key={category}>{category}: <span className="nums">{count}</span></li>
            ))}
          </ul>
          {report.runId ? <p><Link href={`/app/runs/${report.runId}`}>Opened by a run</Link></p> : null}
        </div>
      </div>
    </div>
  );
}
