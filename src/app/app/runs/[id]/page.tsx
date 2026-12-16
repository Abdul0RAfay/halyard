import Link from "next/link";
import { notFound } from "next/navigation";
import { connectDB } from "@/lib/db";
import { durationMs, formatWhen } from "@/lib/format";
import { can } from "@/lib/permissions";
import { resumeIfDue } from "@/lib/server/runner";
import { requireWorkspace } from "@/lib/server/session";
import { Run, RunStep } from "@/lib/server/models";
import { RunButtons } from "@/components/record-forms";
import { PageHead, Pill } from "@/components/ui";

export default async function RunPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  let run = await Run.findOne({ _id: id, workspaceId: user.workspaceId }).lean();
  if (!run) notFound();
  if (run.status === "waiting" && run.resumeAt && new Date(run.resumeAt).getTime() <= Date.now()) {
    await resumeIfDue(id, user.workspaceId);
    run = await Run.findOne({ _id: id, workspaceId: user.workspaceId }).lean();
    if (!run) notFound();
  }
  const steps = await RunStep.find({ runId: id, workspaceId: user.workspaceId }).sort({ startedAt: 1 }).lean();

  return (
    <div>
      <PageHead title={run.workflowName} text={`${run.triggerType}${run.isTest ? " · test" : ""}${run.version ? ` · version ${run.version}` : ""}`}>
        <Pill value={run.status} />
        {can(user.role, "workflow.run") && run.status === "failed" ? <RunButtons runId={id} /> : null}
      </PageHead>
      <p className="small muted">
        Started {formatWhen(run.startedAt, workspace.timezone)}
        {run.finishedAt ? ` · finished ${formatWhen(run.finishedAt, workspace.timezone)}` : ""}
        {run.error ? ` · ${run.error}` : ""}
        {run.skipReason ? ` · ${run.skipReason}` : ""}
      </p>
      <p className="small"><Link href={`/app/workflows/${String(run.workflowId)}`}>Open the workflow</Link></p>
      {steps.length === 0 ? <div className="empty">This run has no steps. A skip is recorded before any step runs.</div> : (
        <table className="data">
          <thead><tr><th>Step</th><th>Status</th><th>Attempt</th><th>Duration</th><th>Detail</th></tr></thead>
          <tbody>
            {steps.map((step) => (
              <tr key={String(step._id)}>
                <td>
                  <strong>{step.label}</strong>
                  <div className="small faint">{step.nodeType}</div>
                </td>
                <td><Pill value={step.status} /></td>
                <td className="nums">{step.attempt}</td>
                <td className="nums small">{durationMs(step.startedAt ? new Date(step.startedAt).toISOString() : null, step.finishedAt ? new Date(step.finishedAt).toISOString() : null)}</td>
                <td className="small">
                  {step.error ? <div style={{ color: "var(--color-bad)" }}>{step.error}</div> : null}
                  <details>
                    <summary>Input and output</summary>
                    <pre className="small" style={{ whiteSpace: "pre-wrap" }}>{JSON.stringify({ input: step.input, output: step.output }, null, 2)}</pre>
                  </details>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
