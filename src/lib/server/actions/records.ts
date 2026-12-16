"use server";

import { revalidatePath } from "next/cache";
import { makeId } from "@/lib/engine/fields";
import { LEAD_STAGES, type LeadStage } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { articleSchema, fieldErrors, incomingEmailSchema, noteSchema, replySchema } from "@/lib/forms";
import { parseCsv } from "@/lib/format";
import { denied, requireUser } from "@/lib/server/session";
import type { ActionResult } from "@/lib/server/action-result";
import { fireMatchingWorkflows, runWorkflowNow } from "@/lib/server/runner";
import {
  Activity,
  Article,
  Conversation,
  DataTable,
  EmailMessage,
  EmailRule,
  Lead,
  Message,
  TableRow,
  Task,
  User,
  Workflow,
} from "@/lib/server/models";

function refreshQueues() {
  revalidatePath("/app");
  revalidatePath("/app/leads");
  revalidatePath("/app/support");
  revalidatePath("/app/email");
  revalidatePath("/app/tasks");
  revalidatePath("/app/outbox");
  revalidatePath("/app/runs");
}

export async function updateLead(id: string, input: { stage?: string; ownerId?: string; note?: string }): Promise<ActionResult> {
  const user = await requireUser();
  if (denied(user.role, "queue.write")) return { ok: false, error: "Your role can't change leads." };
  await connectDB();
  const lead = await Lead.findOne({ _id: id, workspaceId: user.workspaceId });
  if (!lead) return { ok: false, error: "That lead is not in this workspace." };
  if (input.stage && LEAD_STAGES.includes(input.stage as LeadStage) && input.stage !== lead.stage) {
    const previous = lead.stage;
    lead.stage = input.stage;
    await Activity.create({
      workspaceId: user.workspaceId,
      actorType: "user",
      actorId: user.id,
      actorName: user.name,
      entityType: "lead",
      entityId: String(lead._id),
      action: "stage",
      detail: `${previous} → ${input.stage}`,
    });
  }
  if (input.ownerId) {
    const owner = await User.findOne({ _id: input.ownerId, workspaceId: user.workspaceId }).lean();
    if (!owner) return { ok: false, error: "That person is not in this workspace." };
    lead.ownerId = owner._id;
  }
  await lead.save();
  if (input.note?.trim()) {
    const parsed = noteSchema.safeParse({ note: input.note });
    if (!parsed.success) return { ok: false, error: "Check the note.", fieldErrors: fieldErrors(parsed.error) };
    await Activity.create({
      workspaceId: user.workspaceId,
      actorType: "user",
      actorId: user.id,
      actorName: user.name,
      entityType: "lead",
      entityId: String(lead._id),
      action: "note",
      detail: parsed.data.note,
    });
  }
  revalidatePath(`/app/leads/${id}`);
  refreshQueues();
  return { ok: true, message: "Lead updated." };
}

export async function updateConversation(id: string, input: { status?: string; assigneeId?: string; tags?: string; reply?: string }): Promise<ActionResult> {
  const user = await requireUser();
  if (denied(user.role, "queue.write")) return { ok: false, error: "Your role can't change conversations." };
  await connectDB();
  const conversation = await Conversation.findOne({ _id: id, workspaceId: user.workspaceId });
  if (!conversation) return { ok: false, error: "That conversation is not in this workspace." };
  if (input.status && ["Open", "Waiting", "Resolved"].includes(input.status)) conversation.status = input.status;
  if (input.assigneeId === "") conversation.assigneeId = null;
  if (input.assigneeId) {
    const assignee = await User.findOne({ _id: input.assigneeId, workspaceId: user.workspaceId }).lean();
    if (!assignee) return { ok: false, error: "That person is not in this workspace." };
    conversation.assigneeId = assignee._id;
  }
  if (typeof input.tags === "string") {
    conversation.tags = input.tags.split(",").map((tag) => tag.trim()).filter(Boolean).slice(0, 8);
  }
  await conversation.save();
  if (input.reply?.trim()) {
    const parsed = replySchema.safeParse({ body: input.reply });
    if (!parsed.success) return { ok: false, error: "Check the reply.", fieldErrors: fieldErrors(parsed.error) };
    await Message.create({
      workspaceId: user.workspaceId,
      conversationId: conversation._id,
      author: "operator",
      authorName: user.name,
      body: parsed.data.body,
    });
  }
  revalidatePath(`/app/support/${id}`);
  refreshQueues();
  return { ok: true, message: "Conversation updated." };
}

export async function saveArticle(id: string | null, formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  if (denied(user.role, "queue.write")) return { ok: false, error: "Your role can't edit articles." };
  const parsed = articleSchema.safeParse({
    title: formData.get("title"),
    keywords: formData.get("keywords"),
    body: formData.get("body"),
  });
  if (!parsed.success) return { ok: false, error: "Check the article.", fieldErrors: fieldErrors(parsed.error) };
  await connectDB();
  const keywords = parsed.data.keywords.split(",").map((word) => word.trim()).filter(Boolean);
  if (id) {
    const article = await Article.findOne({ _id: id, workspaceId: user.workspaceId });
    if (!article) return { ok: false, error: "That article is not in this workspace." };
    article.title = parsed.data.title;
    article.body = parsed.data.body;
    article.keywords = keywords;
    await article.save();
  } else {
    await Article.create({ workspaceId: user.workspaceId, title: parsed.data.title, body: parsed.data.body, keywords });
  }
  revalidatePath("/app/support/articles");
  return { ok: true, message: "Article saved." };
}

export async function deleteArticle(id: string): Promise<void> {
  const user = await requireUser();
  if (denied(user.role, "queue.write")) return;
  await connectDB();
  await Article.deleteOne({ _id: id, workspaceId: user.workspaceId });
  revalidatePath("/app/support/articles");
}

export async function saveEmailRules(formData: FormData): Promise<ActionResult> {
  const user = await requireUser();
  if (denied(user.role, "queue.write")) return { ok: false, error: "Your role can't edit rules." };
  const categories = ["Support", "Sales", "Billing"] as const;
  await connectDB();
  for (const [position, category] of categories.entries()) {
    const keywords = String(formData.get(category) ?? "")
      .split(",")
      .map((word) => word.trim())
      .filter(Boolean);
    const priority = category === "Billing" ? "high" : "normal";
    await EmailRule.findOneAndUpdate(
      { workspaceId: user.workspaceId, category },
      { workspaceId: user.workspaceId, category, priority, keywords, position },
      { upsert: true },
    );
  }
  revalidatePath("/app/email/rules");
  return { ok: true, message: "Rules saved. Anything that matches none of them is filed as Other." };
}

export async function simulateEmail(_state: ActionResult<{ runId?: string }> | undefined, formData: FormData): Promise<ActionResult<{ runId?: string }>> {
  const user = await requireUser();
  if (denied(user.role, "queue.write")) return { ok: false, error: "Your role can't file email." };
  const parsed = incomingEmailSchema.safeParse({
    from: formData.get("from"),
    subject: formData.get("subject"),
    body: formData.get("body"),
    submissionId: formData.get("submissionId") || makeId(),
  });
  if (!parsed.success) return { ok: false, error: "Check the message.", fieldErrors: fieldErrors(parsed.error) };
  const fired = await fireMatchingWorkflows({
    workspaceId: user.workspaceId,
    triggerType: "email",
    triggerKey: "email",
    payload: { from: parsed.data.from, subject: parsed.data.subject, body: parsed.data.body },
    idempotencyKey: `email:${parsed.data.submissionId}`,
  });
  refreshQueues();
  if (fired.matched === 0) return { ok: false, error: "No live email workflow is listening. Publish Email processing first." };
  const run = fired.results.find((item) => item.run)?.run;
  return { ok: true, message: run ? `Run ${run.status}.` : "Nothing new was started.", data: { runId: run?.id } };
}

export async function markEmail(id: string, reviewed: boolean): Promise<ActionResult> {
  const user = await requireUser();
  if (denied(user.role, "queue.write")) return { ok: false, error: "Your role can't change email." };
  await connectDB();
  await EmailMessage.updateOne({ _id: id, workspaceId: user.workspaceId }, { $set: { reviewed } });
  revalidatePath("/app/email");
  revalidatePath(`/app/email/${id}`);
  return { ok: true };
}

export async function toggleTask(id: string, done: boolean): Promise<ActionResult> {
  const user = await requireUser();
  if (denied(user.role, "queue.write")) return { ok: false, error: "Your role can't change tasks." };
  await connectDB();
  await Task.updateOne({ _id: id, workspaceId: user.workspaceId }, { $set: { done } });
  revalidatePath("/app/tasks");
  return { ok: true };
}

export async function importTableCsv(tableId: string, csv: string): Promise<ActionResult<{ added: number }>> {
  const user = await requireUser();
  if (denied(user.role, "queue.write")) return { ok: false, error: "Your role can't import rows." };
  await connectDB();
  const table = await DataTable.findOne({ _id: tableId, workspaceId: user.workspaceId }).lean();
  if (!table) return { ok: false, error: "That table is not in this workspace." };
  const rows = parseCsv(csv);
  if (rows.length < 2) return { ok: false, error: "The file needs a header row and at least one data row." };
  const headers = rows[0].map((header) => header.trim());
  let added = 0;
  for (const line of rows.slice(1)) {
    const cells: Record<string, string> = {};
    headers.forEach((header, index) => {
      if (header) cells[header] = line[index] ?? "";
    });
    await TableRow.create({ workspaceId: user.workspaceId, tableId: table._id, cells });
    added += 1;
  }
  revalidatePath(`/app/tables/${tableId}`);
  return { ok: true, message: `${added} rows added.`, data: { added } };
}

export async function generateWeeklyReport(): Promise<ActionResult<{ runId: string }>> {
  const user = await requireUser();
  if (denied(user.role, "workflow.run")) return { ok: false, error: "Your role can't run reports." };
  await connectDB();
  const workflow = await Workflow.findOne({
    workspaceId: user.workspaceId,
    templateKey: "weekly-report",
    deletedAt: null,
  });
  if (!workflow) return { ok: false, error: "The weekly report workflow is not in this workspace." };
  const result = await runWorkflowNow(String(workflow._id), user.workspaceId, { source: "generate-now" });
  if (!result.ok || !result.result.run) return { ok: false, error: result.ok ? "The report did not start." : result.error };
  revalidatePath("/app/reports");
  revalidatePath("/app/outbox");
  return { ok: true, message: `Report run ${result.result.run.status}.`, data: { runId: result.result.run.id } };
}
