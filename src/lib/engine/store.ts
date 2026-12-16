import { DuplicateRunError } from "./errors";
import type { RunRecord } from "./types";

export interface RunStore {
  findByKey(workflowId: string, idempotencyKey: string): Promise<RunRecord | null>;
  get(id: string): Promise<RunRecord | null>;
  insert(run: RunRecord): Promise<void>;
  update(run: RunRecord): Promise<void>;
  tryLock(runId: string, lockId: string, ttlMs: number): Promise<boolean>;
  unlock(runId: string, lockId: string): Promise<void>;
}

export class MemoryRunStore implements RunStore {
  private runs = new Map<string, RunRecord>();
  private locks = new Map<string, { lockId: string; until: number }>();

  async findByKey(workflowId: string, idempotencyKey: string): Promise<RunRecord | null> {
    for (const run of this.runs.values()) {
      if (run.workflowId === workflowId && run.idempotencyKey === idempotencyKey) {
        return structuredClone(run);
      }
    }
    return null;
  }

  async get(id: string): Promise<RunRecord | null> {
    const run = this.runs.get(id);
    return run ? structuredClone(run) : null;
  }

  async insert(run: RunRecord): Promise<void> {
    for (const existing of this.runs.values()) {
      if (existing.workflowId === run.workflowId && existing.idempotencyKey === run.idempotencyKey) {
        throw new DuplicateRunError();
      }
    }
    this.runs.set(run.id, structuredClone(run));
  }

  async update(run: RunRecord): Promise<void> {
    if (!this.runs.has(run.id)) throw new Error(`Run ${run.id} is not in the store`);
    this.runs.set(run.id, structuredClone(run));
  }

  async tryLock(runId: string, lockId: string, ttlMs: number): Promise<boolean> {
    if (!this.runs.has(runId)) return false;
    const now = Date.now();
    const current = this.locks.get(runId);
    if (current && current.until > now && current.lockId !== lockId) return false;
    this.locks.set(runId, { lockId, until: now + ttlMs });
    return true;
  }

  async unlock(runId: string, lockId: string): Promise<void> {
    const current = this.locks.get(runId);
    if (current?.lockId === lockId) this.locks.delete(runId);
  }

  all(): RunRecord[] {
    return [...this.runs.values()].map((run) => structuredClone(run));
  }
}
