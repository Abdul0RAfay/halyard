import Link from "next/link";
import { connectDB } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireWorkspace } from "@/lib/server/session";
import { Report, Workflow } from "@/lib/server/models";
import { GenerateReportButton } from "@/components/record-forms";
import { Empty, PageHead } from "@/components/ui";

export default async function ReportsPage() {
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const [reports, weekly] = await Promise.all([
    Report.find({ workspaceId: user.workspaceId }).sort({ generatedAt: -1 }).lean(),
    Workflow.findOne({ workspaceId: user.workspaceId, templateKey: "weekly-report", deletedAt: null }).select("status").lean(),
  ]);

  return (
    <div>
      <PageHead title="Reports" text={weekly ? `Weekly operations report is ${weekly.status}. It is scheduled for Monday at 08:00 ${workspace.timezone}.` : "The weekly report workflow is not in this workspace."}>
        {can(user.role, "workflow.run") ? <GenerateReportButton /> : null}
      </PageHead>
      {reports.length === 0 ? <Empty title="No reports yet" text="Generate one from the weekly workflow, or wait for Monday morning." /> : (
        <table className="data">
          <thead><tr><th>Title</th><th>Period</th><th>Generated</th></tr></thead>
          <tbody>
            {reports.map((report) => (
              <tr key={String(report._id)}>
                <td><Link href={`/app/reports/${String(report._id)}`}>{report.title}</Link></td>
                <td className="small">{formatWhen(report.periodStart, workspace.timezone)} – {formatWhen(report.periodEnd, workspace.timezone)}</td>
                <td className="nums small">{formatWhen(report.generatedAt, workspace.timezone)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
