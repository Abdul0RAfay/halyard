import { NextResponse } from "next/server";
import { publicError } from "@/lib/public-error";
import { authorizeWebhook, executeSavedWorkflow, idempotencyFromRequest } from "@/lib/server/runner";
import { Workflow } from "@/lib/server/models";

export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ workflowId: string }> }) {
  const { workflowId } = await context.params;
  const header = request.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) return NextResponse.json({ error: "Send the workspace key as a Bearer token." }, { status: 401 });

  const allowed = await authorizeWebhook(workflowId, token);
  if (!allowed.ok) return NextResponse.json({ error: allowed.error }, { status: allowed.status });

  const raw = await request.text();
  let payload: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("JSON object required");
    payload = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Send a JSON object." }, { status: 400 });
  }

  try {
    const workflow = await Workflow.findOne({ _id: workflowId, workspaceId: allowed.workspaceId, deletedAt: null });
    if (!workflow) return NextResponse.json({ error: "Workflow not found." }, { status: 404 });
    const result = await executeSavedWorkflow({
      workflow,
      mode: "live",
      triggerType: "webhook",
      payload,
      idempotencyKey: idempotencyFromRequest(request.headers.get("idempotency-key"), raw),
    });
    if (result.ignored) return NextResponse.json({ error: "This workflow is not live." }, { status: 409 });
    return NextResponse.json({
      created: result.created,
      runId: result.run?.id ?? null,
      status: result.run?.status ?? null,
    });
  } catch (error) {
    return NextResponse.json({ error: publicError(error, "The webhook did not run.") }, { status: 500 });
  }
}
