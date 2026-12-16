import Link from "next/link";
import { connectDB } from "@/lib/db";
import { durationMs, excerpt, formatWhen } from "@/lib/format";
import { requireWorkspace } from "@/lib/server/session";
import { Run } from "@/lib/server/models";
import { Empty, PageHead, Pill } from "@/components/ui";

const FILTERS = ["all", "succeeded", "failed", "skipped", "waiting", "running"] as const;

export default async function RunsPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const current = FILTERS.includes(status as typeof FILTERS[number]) ? status! : "all";
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const runs = await Run.find({
    workspaceId: user.workspaceId,
    ...(current === "all" ? {} : { status: current }),
  }).sort({ startedAt: -1 }).limit(100).lean();

  return (
    <div>
      <PageHead title="Runs" text="A run stays readable after the workflow is archived." />
      <div className="filters">
        {FILTERS.map((item) => (
          <Link key={item} href={item === "all" ? "/app/runs" : `/app/runs?status=${item}`} aria-current={current === item ? "page" : undefined}>
            {item === "all" ? "All" : item}
          </Link>
        ))}
      </div>
      {runs.length === 0 ? <Empty title="No runs in this view" text="Publish a workflow, then use Run now or submit a form." href="/app/workflows" action="Workflows" /> : (
        <table className="data">
          <thead><tr><th>Workflow</th><th>Status</th><th>When</th><th>Duration</th><th>Note</th></tr></thead>
          <tbody>
            {runs.map((run) => (
              <tr key={String(run._id)}>
                <td><Link href={`/app/runs/${String(run._id)}`}>{run.workflowName}</Link>{run.isTest ? <div className="small faint">Test</div> : null}</td>
                <td><Pill value={run.status} /></td>
                <td className="nums small">{formatWhen(run.startedAt, workspace.timezone)}</td>
                <td className="nums small">{durationMs(run.startedAt ? new Date(run.startedAt).toISOString() : null, run.finishedAt ? new Date(run.finishedAt).toISOString() : null)}</td>
                <td className="small muted">{excerpt(run.error || run.skipReason || "", 80)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
