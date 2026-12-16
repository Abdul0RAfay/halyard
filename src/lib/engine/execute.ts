import { DuplicateRunError, StepError, isTransientError } from "./errors";
import { asRecord, compare, isBlank, makeId, renderString, resolveOperand, resolvePath, textFrom } from "./fields";
import { exclusiveDownstream, triggerNode } from "./graph";
import type { RunStore } from "./store";
import type { Effects, Graph, RunRecord, StepContext, StepRecord, WfNode, WorkflowStatus } from "./types";

export type WorkflowRef = {
  id: string;
  workspaceId: string;
  name: string;
  status: WorkflowStatus;
};

export type StartRunOptions = {
  store: RunStore;
  effects: Effects;
  workflow: WorkflowRef;
  graph: Graph | null;
  version?: { id: string; number: number } | null;
  mode: "live" | "test";
  triggerType: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  now?: Date;
  maxAttempts?: number;
  backoffMs?: number[];
  sleep?: (ms: number) => Promise<void>;
};

export type StartRunResult = {
  created: boolean;
  ignored: boolean;
  run: RunRecord | null;
};

type ExecuteOptions = StartRunOptions & { graph: Graph };

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function graphForExecution(
  workflow: { status: WorkflowStatus; draftGraph: Graph; publishedGraph: Graph | null },
  mode: "live" | "test",
): Graph | null {
  if (mode === "test") return workflow.draftGraph;
  return workflow.publishedGraph;
}

export async function startRun(options: StartRunOptions): Promise<StartRunResult> {
  if (!options.graph) return { created: false, ignored: true, run: null };
  if (options.mode === "live" && options.workflow.status === "paused") {
    const skipped = await beginRun(options, "skipped", "Workflow is paused");
    return { created: skipped.created, ignored: false, run: skipped.run };
  }
  if (options.mode === "live" && options.workflow.status !== "live") {
    return { created: false, ignored: true, run: null };
  }

  const begun = await beginRun(options, "queued", null);
  if (!begun.created) return { created: false, ignored: false, run: begun.run };
  const run = await executeGraph(begun.run, { ...options, graph: options.graph });
  return { created: true, ignored: false, run };
}

export async function retryRun(options: ExecuteOptions & { runId: string }): Promise<RunRecord> {
  return continueRun({ ...options, expect: "failed" });
}

export async function resumeRun(options: ExecuteOptions & { runId: string }): Promise<RunRecord> {
  return continueRun({ ...options, expect: "waiting" });
}

export async function recoverRun(options: ExecuteOptions & { runId: string }): Promise<RunRecord> {
  return continueRun({ ...options, expect: "running" });
}

async function continueRun(options: ExecuteOptions & { runId: string; expect: "failed" | "waiting" | "running" }): Promise<RunRecord> {
  const current = await options.store.get(options.runId);
  if (!current) throw new StepError("Run not found", false);
  if (current.status === "succeeded" || current.status === "skipped") return current;
  if (options.expect === "failed" && current.status !== "failed") return current;
  if (options.expect === "waiting") {
    if (current.status !== "waiting") return current;
    const now = options.now ?? new Date();
    if (current.resumeAt && new Date(current.resumeAt).getTime() > now.getTime()) return current;
  }
  if (options.expect === "running" && current.status !== "running") return current;

  if (options.expect === "failed") {
    for (const step of current.steps) {
      if (step.status === "failed") {
        step.attempt = 0;
        step.error = null;
      }
    }
  }
  current.status = "running";
  current.error = null;
  current.failedNodeId = null;
  current.finishedAt = null;
  await options.store.update(current);
  return executeGraph(current, options);
}

async function beginRun(
  options: StartRunOptions,
  status: RunRecord["status"],
  skipReason: string | null,
): Promise<{ run: RunRecord; created: boolean }> {
  const existing = await options.store.findByKey(options.workflow.id, options.idempotencyKey);
  if (existing) return { run: existing, created: false };

  const now = (options.now ?? new Date()).toISOString();
  const run: RunRecord = {
    id: makeId(),
    workspaceId: options.workflow.workspaceId,
    workflowId: options.workflow.id,
    workflowName: options.workflow.name,
    versionId: options.version?.id ?? null,
    version: options.version?.number ?? null,
    triggerType: options.triggerType,
    triggerPayload: options.payload,
    idempotencyKey: options.idempotencyKey,
    status,
    isTest: options.mode === "test",
    startedAt: status === "skipped" ? now : null,
    finishedAt: status === "skipped" ? now : null,
    error: null,
    failedNodeId: null,
    resumeAt: null,
    skipReason,
    steps: [],
  };

  try {
    await options.store.insert(run);
  } catch (error) {
    if (error instanceof DuplicateRunError) {
      const winner = await options.store.findByKey(options.workflow.id, options.idempotencyKey);
      if (winner) return { run: winner, created: false };
    }
    throw error;
  }
  return { run, created: true };
}

async function executeGraph(run: RunRecord, options: ExecuteOptions): Promise<RunRecord> {
  const lockId = makeId();
  const locked = await options.store.tryLock(run.id, lockId, 60_000);
  if (!locked) return (await options.store.get(run.id)) ?? run;
  try {
    return await executeUnlocked(run, options);
  } finally {
    await options.store.unlock(run.id, lockId);
  }
}

async function executeUnlocked(run: RunRecord, options: ExecuteOptions): Promise<RunRecord> {
  const now = options.now ?? new Date();
  const graph = options.graph;
  const trigger = triggerNode(graph);
  if (!trigger) {
    run.status = "failed";
    run.error = "This workflow has no trigger.";
    run.finishedAt = now.toISOString();
    await options.store.update(run);
    return run;
  }

  run.status = "running";
  if (!run.startedAt) run.startedAt = now.toISOString();
  await options.store.update(run);

  const finished = new Set<string>();
  const active = new Set<string>();
  const maxAttempts = options.maxAttempts ?? 3;
  const backoff = options.backoffMs ?? [250, 1000];
  const sleep = options.sleep ?? defaultSleep;

  const stamp = () => (options.now ?? new Date()).toISOString();

  const outputs = (): Record<string, unknown> => {
    const map: Record<string, unknown> = {};
    for (const step of run.steps) {
      if (step.status === "succeeded") map[step.nodeId] = step.output;
    }
    return map;
  };

  const ctxFor = (node: WfNode): StepContext => ({
    workspaceId: run.workspaceId,
    workflowId: run.workflowId,
    runId: run.id,
    nodeId: node.id,
    payload: run.triggerPayload,
    steps: outputs(),
    now,
    isTest: run.isTest,
  });

  const evalCtx = () => ({
    payload: run.triggerPayload,
    steps: outputs(),
    vars: {},
  });

  const put = (step: StepRecord) => {
    const index = run.steps.findIndex((item) => item.nodeId === step.nodeId);
    if (index === -1) run.steps.push(step);
    else run.steps[index] = step;
  };

  const failRun = (node: WfNode, message: string) => {
    run.failedNodeId = node.id;
    run.error = `${node.data.label}: ${message}`;
  };

  async function runNode(node: WfNode): Promise<unknown> {
    let attempt = run.steps.find((step) => step.nodeId === node.id)?.attempt ?? 0;
    let lastError = "The step failed";

    while (attempt < maxAttempts) {
      attempt += 1;
      const previous = run.steps.find((step) => step.nodeId === node.id);
      const input = buildInput(node);
      const running: StepRecord = {
        nodeId: node.id,
        nodeType: node.type,
        label: node.data.label,
        status: "running",
        attempt,
        input,
        output: null,
        error: null,
        startedAt: previous?.startedAt ?? stamp(),
        finishedAt: null,
      };
      put(running);
      await options.store.update(run);

      try {
        const output = await invoke(node, input);
        if (isWaitMarker(output)) return output;
        put({
          ...running,
          status: "succeeded",
          output,
          error: null,
          finishedAt: stamp(),
        });
        await options.store.update(run);
        return output;
      } catch (error) {
        lastError = error instanceof Error ? error.message : "The step failed";
        const transient = isTransientError(error);
        put({
          ...running,
          status: "failed",
          error: lastError,
          finishedAt: stamp(),
        });
        failRun(node, lastError);
        await options.store.update(run);
        if (!transient || attempt >= maxAttempts) throw new StepError(run.error ?? lastError, false);
        await sleep(backoff[Math.min(attempt - 1, backoff.length - 1)] ?? 0);
      }
    }

    throw new StepError(run.error ?? lastError, false);
  }

  function buildInput(node: WfNode): Record<string, unknown> {
    const ctx = evalCtx();
    const data = node.data;
    const text = (template: unknown, fallback = "") => {
      const source = template == null || template === "" ? fallback : String(template);
      return renderString(source, ctx);
    };

    switch (node.type) {
      case "trigger":
        return { triggerKind: data.triggerKind ?? "manual", formKey: data.formKey ?? null };
      case "condition":
        return {
          left: resolveOperand(data.left, ctx),
          op: data.op ?? null,
          right: resolveOperand(data.right, ctx),
        };
      case "validate":
        return { field: data.field ?? null, value: resolvePath(data.field, ctx), message: data.message ?? "Missing required value" };
      case "classify":
        return { mode: data.mode ?? "email", text: textFrom(data.source, ctx) };
      case "lead.upsert":
        return {
          name: text(data.name, "{{payload.name}}"),
          email: text(data.email, "{{payload.email}}"),
          company: text(data.company, "{{payload.company}}"),
          phone: text(data.phone, "{{payload.phone}}"),
          message: text(data.message, "{{payload.message}}"),
          source: text(data.source, "{{payload.source}}"),
        };
      case "support.open":
        return {
          name: text(data.name, "{{payload.name}}"),
          email: text(data.email, "{{payload.email}}"),
          message: text(data.message, "{{payload.message}}"),
          intent: text(data.intent, "{{steps.n_classify.intent}}"),
          subject: text(data.subject, ""),
        };
      case "support.draft":
        return {
          conversationId: text(data.conversationId, "{{steps.n_open.conversationId}}"),
          articleId: text(data.articleId, "{{steps.n_classify.articleId}}"),
          articleTitle: text(data.articleTitle, "{{steps.n_classify.articleTitle}}"),
          customerName: text(data.customerName, "{{payload.name}}"),
        };
      case "support.update":
        return {
          conversationId: text(data.conversationId, "{{steps.n_open.conversationId}}"),
          status: data.status ?? "",
          assign: data.assign === true || data.assign === "true",
        };
      case "table.row": {
        const cells = asRecord(data.cells);
        const rendered: Record<string, string> = {};
        for (const [key, value] of Object.entries(cells)) rendered[key] = text(value);
        return { tableName: text(data.tableName), cells: rendered };
      }
      case "email.send":
        return {
          to: text(data.to),
          subject: text(data.subject),
          body: text(data.body),
          kind: text(data.kind, "notification"),
        };
      case "email.store": {
        const classified = findClassified(outputs());
        const link = findLink(outputs());
        return {
          from: text("{{payload.from}}"),
          subject: text("{{payload.subject}}"),
          body: text("{{payload.body}}"),
          category: classified?.category ?? "Other",
          priority: classified?.priority ?? "low",
          extracted: classified?.extracted ?? { phones: [], references: [] },
          linkedType: link.linkedType,
          linkedId: link.linkedId,
        };
      }
      case "task.create":
        return {
          title: text(data.title),
          dueDays: Number(data.dueDays ?? 1),
          relatedType: text(data.relatedType, "lead"),
          relatedId: text(data.relatedId),
        };
      case "report.generate":
        return { reportType: text(data.reportType, "weekly-operations") };
      case "wait":
        return { amount: Number(data.amount ?? 0), unit: String(data.unit ?? "minutes") };
      case "log":
        return { message: text(data.message) };
      default:
        return {};
    }
  }

  async function invoke(node: WfNode, input: Record<string, unknown>): Promise<unknown> {
    const ctx = ctxFor(node);
    switch (node.type) {
      case "trigger":
        return { note: triggerNote(String(input.triggerKind ?? "manual")), triggerKind: input.triggerKind };
      case "condition": {
        const result = compare(input.left, String(input.op ?? ""), input.right);
        return { result, left: input.left, op: input.op, right: input.right, note: result ? "Yes" : "No" };
      }
      case "validate": {
        const value = input.value;
        const message = String(input.message ?? "Missing required value");
        if (isBlank(value) || (node.data.check === "email" && !String(value).includes("@"))) {
          throw new StepError(message, false);
        }
        return { ok: true, value, note: "Checked" };
      }
      case "wait": {
        const amount = Number(input.amount ?? 0);
        const unit = String(input.unit ?? "minutes");
        const multiplier = unit === "days" ? 86_400_000 : unit === "hours" ? 3_600_000 : 60_000;
        if (amount <= 0) return { waited: false, note: "No wait" };
        const resumeAt = new Date(now.getTime() + amount * multiplier).toISOString();
        return { __wait: true, resumeAt, input };
      }
      case "classify":
        return options.effects.classify(ctx, input);
      case "lead.upsert":
        return options.effects.leadUpsert(ctx, input);
      case "support.open":
        return options.effects.supportOpen(ctx, input);
      case "support.draft":
        return options.effects.supportDraft(ctx, input);
      case "support.update":
        return options.effects.supportUpdate(ctx, input);
      case "table.row":
        return options.effects.tableRow(ctx, input);
      case "email.send":
        return options.effects.emailSend(ctx, input);
      case "email.store":
        return options.effects.emailStore(ctx, input);
      case "task.create":
        return options.effects.taskCreate(ctx, input);
      case "report.generate":
        return options.effects.reportGenerate(ctx, input);
      case "log":
        return options.effects.log(ctx, input);
      default:
        throw new StepError("This step type is not available", false);
    }
  }

  async function walkChildren(node: WfNode, output: unknown): Promise<"ok" | "wait"> {
    if (node.type === "condition") {
      const result = Boolean(asRecord(output).result);
      const handle = result ? "yes" : "no";
      const other = result ? "no" : "yes";
      const taken = graph.edges.filter((edge) => edge.source === node.id && edge.sourceHandle === handle);
      const untaken = graph.edges.filter((edge) => edge.source === node.id && edge.sourceHandle === other);
      const skipIds = exclusiveDownstream(graph, taken.map((edge) => edge.target), untaken.map((edge) => edge.target));
      let changed = false;
      for (const id of skipIds) {
        const already = run.steps.find((step) => step.nodeId === id);
        if (already && already.status !== "skipped") continue;
        const skippedNode = graph.nodes.find((item) => item.id === id);
        put({
          nodeId: id,
          nodeType: skippedNode?.type ?? "log",
          label: skippedNode?.data.label ?? id,
          status: "skipped",
          attempt: 0,
          input: null,
          output: { note: "Other branch" },
          error: null,
          startedAt: stamp(),
          finishedAt: stamp(),
        });
        changed = true;
      }
      if (changed) await options.store.update(run);
      if (taken.length === 0) {
        failRun(node, `The ${handle === "yes" ? "Yes" : "No"} path is not connected`);
        throw new StepError(run.error ?? "Branch is not connected", false);
      }
      for (const edge of taken) {
        if ((await walk(edge.target)) === "wait") return "wait";
      }
      return "ok";
    }

    for (const edge of graph.edges.filter((item) => item.source === node.id)) {
      if ((await walk(edge.target)) === "wait") return "wait";
    }
    return "ok";
  }

  async function walk(nodeId: string): Promise<"ok" | "wait"> {
    if (finished.has(nodeId)) return "ok";
    const node = graph.nodes.find((item) => item.id === nodeId);
    if (!node) throw new StepError("A connection points at a missing step", false);

    const existing = run.steps.find((step) => step.nodeId === nodeId);
    if (existing?.status === "skipped") {
      finished.add(nodeId);
      return "ok";
    }
    if (existing?.status === "succeeded") {
      finished.add(nodeId);
      return walkChildren(node, existing.output ?? {});
    }
    if (existing?.status === "waiting") {
      const due = run.resumeAt ? new Date(run.resumeAt).getTime() <= now.getTime() : false;
      if (!due) {
        run.status = "waiting";
        await options.store.update(run);
        return "wait";
      }
      const done: StepRecord = {
        ...existing,
        status: "succeeded",
        error: null,
        finishedAt: stamp(),
        output: { ...asRecord(existing.output), waited: true, note: "Wait finished" },
      };
      put(done);
      run.resumeAt = null;
      await options.store.update(run);
      finished.add(nodeId);
      return walkChildren(node, done.output);
    }

    if (active.has(nodeId)) throw new StepError("This workflow has a cycle", false);
    active.add(nodeId);
    try {
      const output = await runNode(node);
      if (isWaitMarker(output)) {
        put({
          nodeId: node.id,
          nodeType: node.type,
          label: node.data.label,
          status: "waiting",
          attempt: 1,
          input: output.input,
          output: { resumeAt: output.resumeAt, note: "Waiting" },
          error: null,
          startedAt: stamp(),
          finishedAt: null,
        });
        run.status = "waiting";
        run.resumeAt = output.resumeAt;
        await options.store.update(run);
        return "wait";
      }
      finished.add(nodeId);
      return walkChildren(node, output);
    } finally {
      active.delete(nodeId);
    }
  }

  try {
    const result = await walk(trigger.id);
    if (result === "wait") return run;
    run.status = "succeeded";
    run.finishedAt = stamp();
    run.error = null;
    run.failedNodeId = null;
    run.resumeAt = null;
    await options.store.update(run);
    return run;
  } catch (error) {
    run.status = "failed";
    run.finishedAt = stamp();
    if (!run.error) run.error = error instanceof Error ? error.message : "The run failed";
    await options.store.update(run);
    return run;
  }
}

function triggerNote(kind: string): string {
  if (kind === "form") return "Form submitted";
  if (kind === "email") return "Email received";
  if (kind === "schedule") return "Schedule fired";
  if (kind === "webhook") return "Webhook received";
  return "Manual run";
}

function isWaitMarker(output: unknown): output is { __wait: true; resumeAt: string; input: Record<string, unknown> } {
  return Boolean(output && typeof output === "object" && (output as { __wait?: boolean }).__wait === true);
}

function findClassified(steps: Record<string, unknown>): { category: string; priority: string; extracted: unknown } | null {
  for (const output of Object.values(steps)) {
    const record = asRecord(output);
    if (typeof record.category === "string" && typeof record.priority === "string" && record.classifier === "rules") {
      return { category: record.category, priority: record.priority, extracted: record.extracted };
    }
  }
  return null;
}

function findLink(steps: Record<string, unknown>): { linkedType: string; linkedId: string } {
  for (const output of Object.values(steps)) {
    const record = asRecord(output);
    if (typeof record.leadId === "string" && record.leadId) return { linkedType: "lead", linkedId: record.leadId };
    if (typeof record.conversationId === "string" && record.conversationId) return { linkedType: "conversation", linkedId: record.conversationId };
  }
  return { linkedType: "", linkedId: "" };
}
