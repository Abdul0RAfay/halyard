"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { duplicateWorkflow, runNow, setWorkflowStatus } from "@/lib/server/actions/workflows";

export function WorkflowActions({
  id,
  status,
  canWrite,
  canRun,
  canArchive,
}: {
  id: string;
  status: string;
  canWrite: boolean;
  canRun: boolean;
  canArchive: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  function go(task: () => Promise<{ ok: boolean; error?: string }>) {
    start(async () => {
      const result = await task();
      setError(result.ok ? "" : result.error ?? "That did not work.");
      if (result.ok) router.refresh();
    });
  }

  return (
    <div className="actions">
      {canRun && status === "live" ? (
        <button className="btn" type="button" disabled={pending} onClick={() => start(async () => {
          const result = await runNow(id);
          if (!result.ok || !result.data?.runId) {
            setError(result.ok ? "The run did not start." : result.error);
            return;
          }
          router.push(`/app/runs/${result.data.runId}`);
        })}>Run now</button>
      ) : null}
      {canWrite ? (
        <form action={duplicateWorkflow.bind(null, id)}>
          <button className="btn" type="submit" disabled={pending}>Duplicate</button>
        </form>
      ) : null}
      {canWrite && status === "live" ? <button className="btn" type="button" disabled={pending} onClick={() => go(() => setWorkflowStatus(id, "paused"))}>Pause</button> : null}
      {canWrite && status === "paused" ? <button className="btn" type="button" disabled={pending} onClick={() => go(() => setWorkflowStatus(id, "live"))}>Resume</button> : null}
      {canArchive && status !== "archived" ? <button className="btn-bad" type="button" disabled={pending} onClick={() => go(() => setWorkflowStatus(id, "archived"))}>Archive</button> : null}
      {error ? <span className="small" style={{ color: "var(--color-bad)" }}>{error}</span> : null}
    </div>
  );
}
