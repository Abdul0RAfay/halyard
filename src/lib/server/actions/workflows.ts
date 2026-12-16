"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { makeId } from "@/lib/engine/fields";
import { snapshotGraph } from "@/lib/engine/graph";
import { blankGraph, workflowTemplate, type TemplateKey } from "@/lib/engine/templates";
import { validateGraph } from "@/lib/engine/validate";
import type { Graph } from "@/lib/engine/types";
import { connectDB } from "@/lib/db";
import { denied, requireUser } from "@/lib/server/session";
import type { ActionResult } from "@/lib/server/action-result";
import { retryExistingRun, runWorkflowNow, testWorkflow } from "@/lib/server/runner";
import { triggerFields } from "@/lib/server/workflow-meta";
import { Workflow, WorkflowVersion } from "@/lib/server/models";

function revalidateWorkflows() {
  revalidatePath("/app");
  revalidatePath("/app/workflows");
  revalidatePath("/app/runs");
}

export async function createWorkflow(formData: FormData): Promise<void> {
  const user = await requireUser();
  if (denied(user.role, "workflow.write")) redirect("/app/workflows");
  const choice = String(formData.get("template") ?? "blank");
  await connectDB();
  const template = choice !== "blank" ? workflowTemplate(choice as TemplateKey) : null;
  const graph = template ? snapshotGraph(template.graph) : blankGraph();
  const created = await Workflow.create({
    workspaceId: user.workspaceId,
    name: template?.name ?? "Untitled workflow",
    description: template?.description ?? "",
    templateKey: template?.key ?? "",
    status: "draft",
    draftGraph: graph,
    ...triggerFields(graph),
  });
  revalidateWorkflows();
  redirect(`/app/workflows/${created._id}`);
}

export async function saveDraft(id: string, graph: Graph, name?: string): Promise<ActionResult> {
  const user = await requireUser();
  if (denied(user.role, "workflow.write")) return { ok: false, error: "Your role can't edit workflows." };
  await connectDB();
  const workflow = await Workflow.findOne({ _id: id, workspaceId: user.workspaceId, deletedAt: null });
  if (!workflow) return { ok: false, error: "That workflow is not in this workspace." };
  workflow.draftGraph = graph;
  workflow.markModified("draftGraph");
  if (name?.trim()) workflow.name = name.trim();
  const fields = triggerFields(graph);
  workflow.triggerType = fields.triggerType;
  workflow.triggerKey = fields.triggerKey;
  await workflow.save();
  revalidateWorkflows();
  return { ok: true, message: "Draft saved." };
}

export async function publishWorkflow(id: string, graph: Graph): Promise<ActionResult<{ version: number }>> {
  const user = await requireUser();
  if (denied(user.role, "workflow.write")) return { ok: false, error: "Your role can't publish workflows." };
  const issues = validateGraph(graph);
  if (issues.length > 0) return { ok: false, error: "This workflow can't be published yet.", issues };
  await connectDB();
  const workflow = await Workflow.findOne({ _id: id, workspaceId: user.workspaceId, deletedAt: null });
  if (!workflow) return { ok: false, error: "That workflow is not in this workspace." };
  const snapshot = snapshotGraph(graph);
  const versionNumber = (await WorkflowVersion.countDocuments({ workflowId: workflow._id })) + 1;
  const versionId = makeId();
  await WorkflowVersion.create({
    _id: versionId,
    workspaceId: user.workspaceId,
    workflowId: workflow._id,
    version: versionNumber,
    graph: snapshot,
    publishedBy: user.id,
    publishedAt: new Date(),
  });
  const fields = triggerFields(snapshot);
  workflow.draftGraph = snapshot;
  workflow.markModified("draftGraph");
  workflow.publishedVersionId = versionId;
  workflow.status = "live";
  workflow.triggerType = fields.triggerType;
  workflow.triggerKey = fields.triggerKey;
  workflow.deletedAt = null;
  await workflow.save();
  revalidateWorkflows();
  revalidatePath(`/app/workflows/${id}`);
  return { ok: true, message: `Published version ${versionNumber}.`, data: { version: versionNumber } };
}

export async function setWorkflowStatus(id: string, status: "live" | "paused" | "archived"): Promise<ActionResult> {
  const user = await requireUser();
  const action = status === "archived" ? "workflow.delete" : "workflow.write";
  if (denied(user.role, action)) return { ok: false, error: "Your role can't change this workflow." };
  await connectDB();
  const workflow = await Workflow.findOne({ _id: id, workspaceId: user.workspaceId, deletedAt: null });
  if (!workflow) return { ok: false, error: "That workflow is not in this workspace." };
  if (status === "live" && !workflow.publishedVersionId) {
    return { ok: false, error: "Publish the workflow before turning it on." };
  }
  workflow.status = status;
  await workflow.save();
  revalidateWorkflows();
  return { ok: true, message: status === "paused" ? "Workflow paused." : status === "archived" ? "Workflow archived." : "Workflow is live." };
}

export async function duplicateWorkflow(id: string): Promise<void> {
  const user = await requireUser();
  if (denied(user.role, "workflow.write")) return;
  await connectDB();
  const workflow = await Workflow.findOne({ _id: id, workspaceId: user.workspaceId }).lean();
  if (!workflow) return;
  const graph = snapshotGraph(workflow.draftGraph as Graph);
  const created = await Workflow.create({
    workspaceId: user.workspaceId,
    name: `Copy of ${workflow.name}`,
    description: workflow.description,
    templateKey: "",
    status: "draft",
    draftGraph: graph,
    ...triggerFields(graph),
  });
  revalidateWorkflows();
  redirect(`/app/workflows/${created._id}`);
}

export async function runNow(id: string): Promise<ActionResult<{ runId: string }>> {
  const user = await requireUser();
  if (denied(user.role, "workflow.run")) return { ok: false, error: "Your role can't run workflows." };
  const result = await runWorkflowNow(id, user.workspaceId);
  if (!result.ok) return result;
  revalidateWorkflows();
  const runId = result.result.run?.id;
  if (!runId) return { ok: false, error: "The run did not start." };
  return { ok: true, data: { runId }, message: `Run ${result.result.run?.status}.` };
}

export async function testDraft(id: string, graph: Graph, payload: Record<string, unknown>): Promise<ActionResult<{ runId: string }>> {
  const user = await requireUser();
  if (denied(user.role, "workflow.run")) return { ok: false, error: "Your role can't run workflows." };
  const result = await testWorkflow(id, user.workspaceId, graph, payload);
  if (!result.ok) return result;
  const runId = result.result.run?.id;
  if (!runId) return { ok: false, error: "The test run did not start." };
  revalidatePath(`/app/runs/${runId}`);
  return { ok: true, data: { runId }, message: `Test run ${result.result.run?.status}.` };
}

export async function retryRunAction(runId: string): Promise<ActionResult<{ status: string }>> {
  const user = await requireUser();
  if (denied(user.role, "workflow.run")) return { ok: false, error: "Your role can't retry runs." };
  const result = await retryExistingRun(runId, user.workspaceId);
  if (!result.ok) return result;
  revalidateWorkflows();
  revalidatePath(`/app/runs/${runId}`);
  return { ok: true, message: `Run ${result.run.status}.`, data: { status: result.run.status } };
}

export async function restoreVersion(workflowId: string, versionId: string): Promise<ActionResult> {
  const user = await requireUser();
  if (denied(user.role, "workflow.write")) return { ok: false, error: "Your role can't edit workflows." };
  await connectDB();
  const version = await WorkflowVersion.findOne({ _id: versionId, workflowId, workspaceId: user.workspaceId }).lean();
  if (!version) return { ok: false, error: "That version is not in this workspace." };
  const graph = snapshotGraph(version.graph as Graph);
  await Workflow.updateOne(
    { _id: workflowId, workspaceId: user.workspaceId },
    { $set: { draftGraph: graph, ...triggerFields(graph) } },
  );
  revalidatePath(`/app/workflows/${workflowId}`);
  return { ok: true, message: `Version ${version.version} copied into the draft. The live version is unchanged until you publish.` };
}
