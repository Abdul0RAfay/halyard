import { notFound } from "next/navigation";
import mongoose from "mongoose";
import type { Graph } from "@/lib/engine/types";
import { connectDB } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireWorkspace } from "@/lib/server/session";
import { Workflow, WorkflowVersion } from "@/lib/server/models";
import { WorkflowBuilder } from "@/components/builder/workflow-builder";

export default async function WorkflowPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const workflow = await Workflow.findOne({ _id: id, workspaceId: user.workspaceId, deletedAt: null }).lean();
  if (!workflow) notFound();
  const versions = await WorkflowVersion.find({ workflowId: workflow._id, workspaceId: user.workspaceId }).sort({ version: -1 }).lean();
  const graph = workflow.draftGraph as Graph;

  return (
    <WorkflowBuilder
      workflowId={String(workflow._id)}
      name={workflow.name}
      status={workflow.status}
      timeZone={workspace.timezone}
      canWrite={can(user.role, "workflow.write")}
      canRun={can(user.role, "workflow.run")}
      canArchive={can(user.role, "workflow.delete")}
      initial={graph}
      versions={versions.map((version) => ({
        id: String(version._id),
        version: version.version,
        publishedAt: formatWhen(version.publishedAt, workspace.timezone),
      }))}
    />
  );
}
