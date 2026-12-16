import Link from "next/link";
import { shippedTemplates } from "@/lib/engine/templates";
import { connectDB } from "@/lib/db";
import { formatWhen, percent } from "@/lib/format";
import { can } from "@/lib/permissions";
import { createWorkflow } from "@/lib/server/actions/workflows";
import { requireWorkspace } from "@/lib/server/session";
import { Workflow } from "@/lib/server/models";
import { WorkflowActions } from "@/components/workflow-actions";
import { Empty, PageHead, Pill } from "@/components/ui";

export default async function WorkflowsPage({ searchParams }: { searchParams: Promise<{ archived?: string }> }) {
  const { archived } = await searchParams;
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const showArchived = archived === "1";
  const workflows = await Workflow.find({
    workspaceId: user.workspaceId,
    deletedAt: null,
    ...(showArchived ? {} : { status: { $ne: "archived" } }),
  }).sort({ updatedAt: -1 }).lean();
  const canWrite = can(user.role, "workflow.write");
  const canRun = can(user.role, "workflow.run");
  const canArchive = can(user.role, "workflow.delete");

  return (
    <div>
      <PageHead title="Workflows" text="Draft edits do not change a live version until you publish.">
        {canWrite ? (
          <form action={createWorkflow} className="actions">
            <select name="template" aria-label="Template" defaultValue="support-auto-reply">
              <option value="blank">Blank</option>
              {shippedTemplates().map((template) => <option key={template.key} value={template.key}>{template.name}</option>)}
            </select>
            <button className="btn-primary" type="submit">Create</button>
          </form>
        ) : null}
      </PageHead>
      <div className="filters">
        <Link href="/app/workflows" aria-current={showArchived ? undefined : "page"}>Active</Link>
        <Link href="/app/workflows?archived=1" aria-current={showArchived ? "page" : undefined}>Including archived</Link>
      </div>
      {workflows.length === 0 ? (
        <Empty title="No workflows yet" text="Start from a template or a blank canvas. The four standard ones are support, leads, email, and the Monday report." />
      ) : (
        <table className="data">
          <thead>
            <tr><th>Name</th><th>Status</th><th>Trigger</th><th>Last run</th><th>Success</th><th></th></tr>
          </thead>
          <tbody>
            {workflows.map((workflow) => (
              <tr key={String(workflow._id)}>
                <td>
                  <Link href={`/app/workflows/${String(workflow._id)}`}>{workflow.name}</Link>
                  {workflow.description ? <div className="small muted">{workflow.description}</div> : null}
                </td>
                <td><Pill value={workflow.status} /></td>
                <td className="small">{workflow.triggerType}</td>
                <td className="small nums">{workflow.lastRunAt ? <>{formatWhen(workflow.lastRunAt, workspace.timezone)} <Pill value={workflow.lastRunStatus ?? ""} /></> : "—"}</td>
                <td className="nums">{percent(workflow.stats?.succeeded ?? 0, (workflow.stats?.succeeded ?? 0) + (workflow.stats?.failed ?? 0))}</td>
                <td>
                  <WorkflowActions
                    id={String(workflow._id)}
                    status={workflow.status}
                    canWrite={canWrite}
                    canRun={canRun}
                    canArchive={canArchive}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
