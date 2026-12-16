import { createHash, timingSafeEqual } from "node:crypto";
import { graphForExecution, recoverRun, resumeRun, retryRun, startRun, type StartRunResult } from "@/lib/engine/execute";
import { triggerNode } from "@/lib/engine/graph";
import { makeId } from "@/lib/engine/fields";
import { scheduleFromNodeData, mostRecentSlot } from "@/lib/engine/schedule";
import type { Graph, RunRecord, WorkflowStatus } from "@/lib/engine/types";
import { connectDB } from "@/lib/db";
import { createEffects } from "@/lib/server/effects";
import { hashSecret } from "@/lib/server/integrations";
import { Run, WebhookKey, Workflow, WorkflowVersion, Workspace } from "@/lib/server/models";
import { MongoRunStore } from "@/lib/server/run-store";

type WorkflowLike = {
  _id: unknown;
  workspaceId: unknown;
  name: string;
  status: WorkflowStatus;
  draftGraph: Graph;
  publishedVersionId?: string | null;
};

async function loadVersion(versionId: string | null | undefined): Promise<{ id: string; number: number; graph: Graph } | null> {
  if (!versionId) return null;
  const version = await WorkflowVersion.findById(versionId).lean();
  if (!version) return null;
  return { id: String(version._id), number: version.version, graph: version.graph as Graph };
}

async function refreshStats(workflowId: string) {
  const base = { workflowId, isTest: false };
  const [total, succeeded, failed, skipped, last] = await Promise.all([
    Run.countDocuments(base),
    Run.countDocuments({ ...base, status: "succeeded" }),
    Run.countDocuments({ ...base, status: "failed" }),
    Run.countDocuments({ ...base, status: "skipped" }),
    Run.findOne(base).sort({ startedAt: -1 }).select("startedAt status").lean(),
  ]);
  await Workflow.updateOne(
    { _id: workflowId },
    {
      $set: {
        stats: { total, succeeded, failed, skipped },
        lastRunAt: last?.startedAt ?? null,
        lastRunStatus: last?.status ?? null,
      },
    },
  );
}

export async function executeSavedWorkflow(input: {
  workflow: WorkflowLike;
  mode: "live" | "test";
  triggerType: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  now?: Date;
}): Promise<StartRunResult> {
  await connectDB();
  const version = input.mode === "live" ? await loadVersion(input.workflow.publishedVersionId) : null;
  const graph = graphForExecution(
    {
      status: input.workflow.status,
      draftGraph: input.workflow.draftGraph as Graph,
      publishedGraph: version?.graph ?? null,
    },
    input.mode,
  );
  const store = new MongoRunStore();
  const effects = createEffects(String(input.workflow.workspaceId));
  const result = await startRun({
    store,
    effects,
    workflow: {
      id: String(input.workflow._id),
      workspaceId: String(input.workflow.workspaceId),
      name: input.workflow.name,
      status: input.workflow.status,
    },
    graph,
    version: version ? { id: version.id, number: version.number } : null,
    mode: input.mode,
    triggerType: input.triggerType,
    payload: input.payload,
    idempotencyKey: input.idempotencyKey,
    now: input.now,
  });
  if (result.run && !result.run.isTest) await refreshStats(String(input.workflow._id));
  return result;
}

export async function fireMatchingWorkflows(input: {
  workspaceId: string;
  triggerType: string;
  triggerKey: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
}): Promise<{ results: StartRunResult[]; matched: number }> {
  await connectDB();
  const workflows = await Workflow.find({
    workspaceId: input.workspaceId,
    status: { $in: ["live", "paused"] },
    triggerType: input.triggerType,
    triggerKey: input.triggerKey,
    deletedAt: null,
    publishedVersionId: { $ne: null },
  });
  const results: StartRunResult[] = [];
  for (const workflow of workflows) {
    results.push(await executeSavedWorkflow({
      workflow: workflow as unknown as WorkflowLike,
      mode: "live",
      triggerType: input.triggerType,
      payload: input.payload,
      idempotencyKey: input.idempotencyKey,
    }));
  }
  return { results, matched: workflows.length };
}

export async function runWorkflowNow(workflowId: string, workspaceId: string, payload: Record<string, unknown> = { source: "run-now" }) {
  await connectDB();
  const workflow = await Workflow.findOne({ _id: workflowId, workspaceId, deletedAt: null });
  if (!workflow) return { ok: false as const, error: "That workflow is not in this workspace." };
  const result = await executeSavedWorkflow({
    workflow: workflow as unknown as WorkflowLike,
    mode: "live",
    triggerType: workflow.triggerType || "manual",
    payload,
    idempotencyKey: `manual:${makeId()}`,
  });
  if (result.ignored) return { ok: false as const, error: "This workflow is not live. Publish it before running it." };
  return { ok: true as const, result };
}

export async function testWorkflow(workflowId: string, workspaceId: string, graph: Graph, payload: Record<string, unknown>) {
  await connectDB();
  const workflow = await Workflow.findOne({ _id: workflowId, workspaceId, deletedAt: null });
  if (!workflow) return { ok: false as const, error: "That workflow is not in this workspace." };
  workflow.draftGraph = graph;
  workflow.markModified("draftGraph");
  await workflow.save();
  const result = await executeSavedWorkflow({
    workflow: { ...(workflow.toObject() as object), draftGraph: graph, status: workflow.status } as WorkflowLike,
    mode: "test",
    triggerType: "manual",
    payload,
    idempotencyKey: `test:${makeId()}`,
  });
  return { ok: true as const, result };
}

async function continueExisting(runId: string, workspaceId: string, kind: "failed" | "waiting" | "running"): Promise<RunRecord | null> {
  await connectDB();
  const run = await Run.findOne({ _id: runId, workspaceId }).lean();
  if (!run) return null;
  const workflow = await Workflow.findOne({ _id: run.workflowId, workspaceId });
  if (!workflow) return null;
  const version = run.versionId ? await loadVersion(run.versionId) : await loadVersion(workflow.publishedVersionId);
  const graph = (version?.graph ?? (run.isTest ? workflow.draftGraph : null)) as Graph | null;
  if (!graph) return null;
  const options = {
    store: new MongoRunStore(),
    effects: createEffects(workspaceId),
    workflow: {
      id: String(workflow._id),
      workspaceId,
      name: workflow.name,
      status: workflow.status as WorkflowStatus,
    },
    graph,
    version: version ? { id: version.id, number: version.number } : null,
    mode: run.isTest ? "test" as const : "live" as const,
    triggerType: run.triggerType,
    payload: (run.triggerPayload ?? {}) as Record<string, unknown>,
    idempotencyKey: run.idempotencyKey,
    runId,
    now: new Date(),
  };
  const updated = kind === "failed" ? await retryRun(options) : kind === "waiting" ? await resumeRun(options) : await recoverRun(options);
  if (!updated.isTest) await refreshStats(String(workflow._id));
  return updated;
}

export async function retryExistingRun(runId: string, workspaceId: string) {
  const run = await continueExisting(runId, workspaceId, "failed");
  if (!run) return { ok: false as const, error: "That run is not in this workspace." };
  return { ok: true as const, run };
}

export async function resumeIfDue(runId: string, workspaceId: string) {
  return continueExisting(runId, workspaceId, "waiting");
}

export async function runDueSchedules(now = new Date()) {
  await connectDB();
  const workflows = await Workflow.find({
    status: { $in: ["live", "paused"] },
    triggerType: "schedule",
    deletedAt: null,
    publishedVersionId: { $ne: null },
  });
  const scheduled: Array<{ workflowId: string; status: string; created: boolean }> = [];
  for (const workflow of workflows) {
    const workspace = await Workspace.findById(workflow.workspaceId).lean();
    const version = await loadVersion(workflow.publishedVersionId);
    if (!version || !workspace) continue;
    const spec = scheduleFromNodeData(triggerNode(version.graph)?.data);
    if (!spec) continue;
    const slot = mostRecentSlot(spec, now, workspace.timezone);
    const result = await executeSavedWorkflow({
      workflow: workflow as unknown as WorkflowLike,
      mode: "live",
      triggerType: "schedule",
      payload: { slot: slot.key, source: "cron" },
      idempotencyKey: slot.key,
      now,
    });
    scheduled.push({
      workflowId: String(workflow._id),
      status: result.run?.status ?? (result.ignored ? "ignored" : "unknown"),
      created: result.created,
    });
  }

  const waiting = await Run.find({ status: "waiting", resumeAt: { $lte: now } }).select("_id workspaceId").lean();
  let resumed = 0;
  for (const run of waiting) {
    const updated = await continueExisting(String(run._id), String(run.workspaceId), "waiting");
    if (updated && updated.status !== "waiting") resumed += 1;
  }

  const staleBefore = new Date(now.getTime() - 60_000);
  const stale = await Run.find({
    status: "running",
    startedAt: { $lt: staleBefore },
    $or: [{ lockUntil: null }, { lockUntil: { $lt: now } }],
  }).select("_id workspaceId").limit(20).lean();
  let recovered = 0;
  for (const run of stale) {
    const updated = await continueExisting(String(run._id), String(run.workspaceId), "running");
    if (updated) recovered += 1;
  }

  return { scheduled, resumed, recovered };
}

export async function authorizeWebhook(workflowId: string, token: string): Promise<{ ok: true; workspaceId: string } | { ok: false; status: number; error: string }> {
  await connectDB();
  const workflow = await Workflow.findOne({ _id: workflowId, deletedAt: null }).lean();
  if (!workflow) return { ok: false, status: 404, error: "Workflow not found." };
  if (workflow.triggerType !== "webhook") return { ok: false, status: 409, error: "This workflow does not take webhooks." };
  const keys = await WebhookKey.find({ workspaceId: workflow.workspaceId }).lean();
  const hashed = hashSecret(token);
  const match = keys.some((key) => safeEqual(key.hash, hashed));
  if (!match) return { ok: false, status: 401, error: "The webhook key is not valid for this workspace." };
  return { ok: true, workspaceId: String(workflow.workspaceId) };
}

export function idempotencyFromRequest(header: string | null, body: string): string {
  if (header && header.trim().length >= 8) return `hook:${header.trim()}`;
  return `hook:${createHash("sha256").update(body).digest("hex")}`;
}

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
