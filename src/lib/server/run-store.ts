import mongoose from "mongoose";
import { DuplicateRunError } from "@/lib/engine/errors";
import { isMongoDuplicate } from "@/lib/engine/idempotency";
import type { RunStore } from "@/lib/engine/store";
import type { RunRecord, StepRecord } from "@/lib/engine/types";
import { Run, RunStep } from "@/lib/server/models";

function oid(id: string): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId(id);
}

function iso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function date(value: string | null): Date | null {
  return value ? new Date(value) : null;
}

type StepDoc = {
  nodeId: string;
  nodeType: string;
  label: string;
  status: StepRecord["status"];
  attempt: number;
  input: unknown;
  output: unknown;
  error: string | null;
  startedAt?: Date | null;
  finishedAt?: Date | null;
};

function stepFromDoc(doc: StepDoc): StepRecord {
  return {
    nodeId: doc.nodeId,
    nodeType: doc.nodeType,
    label: doc.label,
    status: doc.status,
    attempt: doc.attempt ?? 0,
    input: doc.input ?? null,
    output: doc.output ?? null,
    error: doc.error ?? null,
    startedAt: iso(doc.startedAt) ?? new Date(0).toISOString(),
    finishedAt: iso(doc.finishedAt),
  };
}

async function readRun(id: string): Promise<RunRecord | null> {
  const doc = await Run.findById(id).lean();
  if (!doc) return null;
  const steps = await RunStep.find({ runId: id }).sort({ startedAt: 1 }).lean();
  return {
    id: String(doc._id),
    workspaceId: String(doc.workspaceId),
    workflowId: String(doc.workflowId),
    workflowName: doc.workflowName,
    versionId: doc.versionId ?? null,
    version: doc.version ?? null,
    triggerType: doc.triggerType,
    triggerPayload: (doc.triggerPayload ?? {}) as Record<string, unknown>,
    idempotencyKey: doc.idempotencyKey,
    status: doc.status as RunRecord["status"],
    isTest: Boolean(doc.isTest),
    startedAt: iso(doc.startedAt),
    finishedAt: iso(doc.finishedAt),
    error: doc.error ?? null,
    failedNodeId: doc.failedNodeId ?? null,
    resumeAt: iso(doc.resumeAt),
    skipReason: doc.skipReason ?? null,
    steps: steps.map((step) => stepFromDoc(step as StepDoc)),
  };
}

export class MongoRunStore implements RunStore {
  async findByKey(workflowId: string, idempotencyKey: string): Promise<RunRecord | null> {
    const doc = await Run.findOne({ workflowId: oid(workflowId), idempotencyKey }).select("_id").lean();
    if (!doc) return null;
    return readRun(String(doc._id));
  }

  async get(id: string): Promise<RunRecord | null> {
    return readRun(id);
  }

  async insert(run: RunRecord): Promise<void> {
    try {
      await Run.create({
        _id: run.id,
        workspaceId: oid(run.workspaceId),
        workflowId: oid(run.workflowId),
        workflowName: run.workflowName,
        versionId: run.versionId,
        version: run.version,
        triggerType: run.triggerType,
        triggerPayload: run.triggerPayload,
        idempotencyKey: run.idempotencyKey,
        status: run.status,
        isTest: run.isTest,
        startedAt: date(run.startedAt),
        finishedAt: date(run.finishedAt),
        error: run.error,
        failedNodeId: run.failedNodeId,
        resumeAt: date(run.resumeAt),
        skipReason: run.skipReason,
      });
    } catch (error) {
      if (isMongoDuplicate(error)) throw new DuplicateRunError();
      throw error;
    }
  }

  async update(run: RunRecord): Promise<void> {
    await Run.updateOne(
      { _id: run.id },
      {
        $set: {
          status: run.status,
          isTest: run.isTest,
          startedAt: date(run.startedAt),
          finishedAt: date(run.finishedAt),
          error: run.error,
          failedNodeId: run.failedNodeId,
          resumeAt: date(run.resumeAt),
          skipReason: run.skipReason,
          workflowName: run.workflowName,
        },
      },
    );
    if (run.steps.length === 0) return;
    await RunStep.bulkWrite(
      run.steps.map((step) => ({
        updateOne: {
          filter: { runId: run.id, nodeId: step.nodeId },
          update: {
            $set: {
              workspaceId: oid(run.workspaceId),
              runId: run.id,
              nodeId: step.nodeId,
              nodeType: step.nodeType,
              label: step.label,
              status: step.status,
              attempt: step.attempt,
              input: step.input,
              output: step.output,
              error: step.error,
              startedAt: date(step.startedAt),
              finishedAt: date(step.finishedAt),
            },
            $setOnInsert: { _id: `${run.id}:${step.nodeId}` },
          },
          upsert: true,
        },
      })),
    );
  }

  async tryLock(runId: string, lockId: string, ttlMs: number): Promise<boolean> {
    const now = new Date();
    const updated = await Run.findOneAndUpdate(
      {
        _id: runId,
        $or: [{ lockUntil: null }, { lockUntil: { $lt: now } }, { lockId }],
      },
      { $set: { lockId, lockUntil: new Date(now.getTime() + ttlMs) } },
    );
    return Boolean(updated);
  }

  async unlock(runId: string, lockId: string): Promise<void> {
    await Run.updateOne({ _id: runId, lockId }, { $set: { lockId: null, lockUntil: null } });
  }
}
