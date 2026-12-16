"use server";

import { makeId } from "@/lib/engine/fields";
import { connectDB } from "@/lib/db";
import { contactSchema, fieldErrors, leadFormSchema, supportFormSchema } from "@/lib/forms";
import type { ActionResult } from "@/lib/server/action-result";
import { fireMatchingWorkflows } from "@/lib/server/runner";
import { Workspace } from "@/lib/server/models";

async function workspaceId(slug: string): Promise<string | null> {
  await connectDB();
  const workspace = await Workspace.findOne({ slug }).select("_id").lean();
  return workspace ? String(workspace._id) : null;
}

function outcome(matched: number, status: string | undefined, created: boolean): ActionResult {
  if (matched === 0) return { ok: false, error: "Nothing is listening for this form. The workflow needs to be published first." };
  if (!created) return { ok: true, message: "This request was already received." };
  if (status === "skipped") return { ok: true, message: "The workflow is paused, so the request was recorded and not run." };
  if (status === "failed") return { ok: false, error: "The workflow ran and stopped on a step. The team can see it in the run history." };
  return { ok: true, message: "Received. The team has it." };
}

export async function submitLeadForm(slug: string, _state: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const parsed = leadFormSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    company: formData.get("company"),
    phone: formData.get("phone"),
    message: formData.get("message"),
    source: "lead-form",
    submissionId: formData.get("submissionId") || makeId(),
  });
  if (!parsed.success) return { ok: false, error: "Check the form.", fieldErrors: fieldErrors(parsed.error) };
  const id = await workspaceId(slug);
  if (!id) return { ok: false, error: "That form is not available." };
  const fired = await fireMatchingWorkflows({
    workspaceId: id,
    triggerType: "form",
    triggerKey: "lead",
    payload: parsed.data,
    idempotencyKey: `form:${parsed.data.submissionId}`,
  });
  const run = fired.results.find((item) => item.run)?.run;
  const created = fired.results.some((item) => item.created);
  return outcome(fired.matched, run?.status, created);
}

export async function submitSupportForm(slug: string, _state: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const parsed = supportFormSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    message: formData.get("message"),
    submissionId: formData.get("submissionId") || makeId(),
  });
  if (!parsed.success) return { ok: false, error: "Check the form.", fieldErrors: fieldErrors(parsed.error) };
  const id = await workspaceId(slug);
  if (!id) return { ok: false, error: "That form is not available." };
  const fired = await fireMatchingWorkflows({
    workspaceId: id,
    triggerType: "form",
    triggerKey: "support",
    payload: { ...parsed.data, source: "support-widget" },
    idempotencyKey: `form:${parsed.data.submissionId}`,
  });
  const run = fired.results.find((item) => item.run)?.run;
  const created = fired.results.some((item) => item.created);
  return outcome(fired.matched, run?.status, created);
}

export async function submitContact(_state: ActionResult | undefined, formData: FormData): Promise<ActionResult> {
  const parsed = contactSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    company: formData.get("company"),
    phone: formData.get("phone"),
    message: formData.get("message"),
    source: "contact",
    submissionId: formData.get("submissionId") || makeId(),
  });
  if (!parsed.success) return { ok: false, error: "Check the form.", fieldErrors: fieldErrors(parsed.error) };
  const id = await workspaceId("marlow-finch");
  if (!id) return { ok: false, error: "The intake workflow is not available yet." };
  const fired = await fireMatchingWorkflows({
    workspaceId: id,
    triggerType: "form",
    triggerKey: "lead",
    payload: parsed.data,
    idempotencyKey: `form:${parsed.data.submissionId}`,
  });
  const run = fired.results.find((item) => item.run)?.run;
  const created = fired.results.some((item) => item.created);
  return outcome(fired.matched, run?.status, created);
}
