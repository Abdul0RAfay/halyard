import mongoose from "mongoose";
import { classifyEmail, classifySupport, scoreLead } from "@/lib/engine/classify";
import { StepError } from "@/lib/engine/errors";
import { asRecord, parseAddress } from "@/lib/engine/fields";
import { createOnce, isMongoDuplicate } from "@/lib/engine/idempotency";
import type { Effects, StepContext } from "@/lib/engine/types";
import { appendSheet, deliverEmail, integrationState } from "@/lib/server/integrations";
import {
  Activity,
  Article,
  Connection,
  Conversation,
  DataTable,
  EmailMessage,
  EmailRule,
  Lead,
  Message,
  Outbox,
  Report,
  TableRow,
  Task,
  User,
  Workspace,
} from "@/lib/server/models";
import { buildWeeklyReport } from "@/lib/server/report";

function str(value: unknown): string {
  return value == null ? "" : String(value).trim();
}

function oid(id: string): mongoose.Types.ObjectId {
  return new mongoose.Types.ObjectId(id);
}

async function pickPerson(workspaceId: mongoose.Types.ObjectId, kind: "lead" | "conversation") {
  const operators = await User.find({ workspaceId, role: "operator" }).sort({ name: 1 });
  const pool = operators.length > 0 ? operators : await User.find({ workspaceId, role: "owner" }).sort({ name: 1 });
  if (pool.length === 0) return null;
  const ranked = await Promise.all(
    pool.map(async (user) => {
      const count = kind === "lead"
        ? await Lead.countDocuments({ workspaceId, ownerId: user._id, stage: { $nin: ["Won", "Lost"] } })
        : await Conversation.countDocuments({ workspaceId, assigneeId: user._id, status: { $ne: "Resolved" } });
      return { user, count };
    }),
  );
  ranked.sort((a, b) => a.count - b.count || a.user.name.localeCompare(b.user.name));
  return ranked[0]?.user ?? null;
}

async function ownerUser(workspaceId: mongoose.Types.ObjectId) {
  return User.findOne({ workspaceId, role: "owner" }).sort({ createdAt: 1 });
}

export function createEffects(workspaceId: string): Effects {
  const ws = oid(workspaceId);

  return {
    async classify(_ctx, input) {
      const text = str(input.text);
      if (input.mode === "support") {
        const articles = await Article.find({ workspaceId: ws }).lean();
        return {
          ...classifySupport(text, articles.map((article) => ({
            id: String(article._id),
            title: article.title,
            body: article.body,
            keywords: article.keywords ?? [],
          }))),
        };
      }
      const rules = await EmailRule.find({ workspaceId: ws }).sort({ position: 1 }).lean();
      return {
        ...classifyEmail(text, rules.map((rule) => ({
          category: rule.category,
          priority: rule.priority as "low" | "normal" | "high",
          keywords: rule.keywords ?? [],
        }))),
      };
    },

    async leadUpsert(ctx, input) {
      const parsed = parseAddress(str(input.email));
      const email = (parsed.email || str(input.email)).toLowerCase();
      const name = str(input.name) || parsed.name || email;
      if (!email.includes("@")) throw new StepError("Missing email address", false);
      const company = str(input.company);
      const phone = str(input.phone);
      const message = str(input.message);
      const source = str(input.source) || "workflow";
      const score = scoreLead({ email, company, phone, message, source });

      const byRun = await Lead.findOne({ workspaceId: ws, createdByRunId: ctx.runId, sourceNodeId: ctx.nodeId });
      if (byRun) return leadResult(byRun, byRun.createdByRunId === ctx.runId, await personName(byRun.ownerId));

      const existing = await Lead.findOne({ workspaceId: ws, email });
      if (existing) {
        if (message) existing.message = message;
        if (phone) existing.phone = phone;
        if (company && !existing.company) existing.company = company;
        if (name && existing.name === existing.email) existing.name = name;
        existing.score = Math.max(existing.score ?? 0, score);
        await existing.save();
        await Activity.create({
          workspaceId: ws,
          actorType: "workflow",
          actorName: "Workflow",
          entityType: "lead",
          entityId: String(existing._id),
          action: "updated",
          detail: `Matched an existing lead by email. Score ${existing.score}.`,
        });
        return leadResult(existing, false, await personName(existing.ownerId));
      }

      const owner = await pickPerson(ws, "lead");
      try {
        const created = await Lead.create({
          workspaceId: ws,
          name,
          email,
          company,
          phone,
          message,
          source,
          score,
          stage: "New",
          ownerId: owner?._id ?? null,
          createdByRunId: ctx.runId,
          sourceNodeId: ctx.nodeId,
        });
        await Activity.create({
          workspaceId: ws,
          actorType: "workflow",
          actorName: "Workflow",
          entityType: "lead",
          entityId: String(created._id),
          action: "created",
          detail: `New lead, score ${score}.`,
        });
        return leadResult(created, true, owner?.name ?? "");
      } catch (error) {
        if (!isMongoDuplicate(error)) throw error;
        const again = await Lead.findOne({ workspaceId: ws, email });
        if (!again) throw error;
        return leadResult(again, false, await personName(again.ownerId));
      }
    },

    async supportOpen(ctx, input) {
      const parsed = parseAddress(str(input.email) || str(input.name));
      const email = (parsed.email || str(input.email)).toLowerCase();
      const name = str(input.name) || parsed.name || email || "Unknown";
      const message = str(input.message);
      const subject = (str(input.subject) || message || "Support request").split("\n")[0]?.slice(0, 90) || "Support request";
      const existing = await Conversation.findOne({ workspaceId: ws, createdByRunId: ctx.runId, sourceNodeId: ctx.nodeId });
      if (existing) {
        return { conversationId: String(existing._id), status: existing.status, subject: existing.subject, note: "Conversation already open" };
      }
      const conversation = await Conversation.create({
        workspaceId: ws,
        name,
        email,
        subject,
        status: "Open",
        intent: str(input.intent),
        tags: [],
        createdByRunId: ctx.runId,
        sourceNodeId: ctx.nodeId,
      });
      await Message.create({
        workspaceId: ws,
        conversationId: conversation._id,
        author: "customer",
        authorName: name,
        body: message || subject,
        runId: ctx.runId,
        nodeId: `${ctx.nodeId}:customer`,
      });
      return { conversationId: String(conversation._id), status: "Open", subject, note: "Conversation opened" };
    },

    async supportDraft(_ctx, input) {
      const workspace = await Workspace.findById(ws).lean();
      const firm = workspace?.name ?? "the team";
      const articleId = str(input.articleId);
      const article = articleId && mongoose.isValidObjectId(articleId)
        ? await Article.findOne({ _id: articleId, workspaceId: ws }).lean()
        : null;
      const customer = str(input.customerName) || "there";
      const draft = article
        ? `Hello ${customer},\n\nThis sounds like “${article.title}”.\n\n${article.body}\n\nIf that doesn't cover it, reply with a bit more detail and a person will take it from here.\n\n${firm}`
        : `Hello ${customer},\n\nThanks for writing. Someone on the ${firm} desk will pick this up.`;
      return {
        draft,
        articleId: article ? String(article._id) : "",
        articleTitle: article?.title ?? "",
        conversationId: str(input.conversationId),
        note: article ? `Draft written from “${article.title}”` : "No article matched, so the draft asks a person to take it",
      };
    },

    async supportUpdate(_ctx, input) {
      const conversationId = str(input.conversationId);
      if (!mongoose.isValidObjectId(conversationId)) throw new StepError("The conversation is missing", false);
      const conversation = await Conversation.findOne({ _id: conversationId, workspaceId: ws });
      if (!conversation) throw new StepError("The conversation is not in this workspace", false);
      const assign = input.assign === true;
      let assigneeName = "";
      let assigneeEmail = "";
      if (assign) {
        const person = await pickPerson(ws, "conversation");
        if (person) {
          conversation.assigneeId = person._id;
          assigneeName = person.name;
          assigneeEmail = person.email;
        }
      }
      if (str(input.status)) conversation.status = str(input.status);
      conversation.intent = conversation.intent || "";
      await conversation.save();
      if (assign && assigneeName) {
        await Activity.create({
          workspaceId: ws,
          actorType: "workflow",
          actorName: "Workflow",
          entityType: "conversation",
          entityId: String(conversation._id),
          action: "assigned",
          detail: `Assigned to ${assigneeName}.`,
        });
      }
      return {
        conversationId: String(conversation._id),
        status: conversation.status,
        assigneeName,
        assigneeEmail,
        note: assign ? `Assigned to ${assigneeName || "nobody available"}` : `Status set to ${conversation.status}`,
      };
    },

    async tableRow(ctx, input) {
      const tableName = str(input.tableName) || "Table";
      let table = await DataTable.findOne({ workspaceId: ws, name: tableName });
      if (!table) {
        try {
          table = await DataTable.create({ workspaceId: ws, name: tableName });
        } catch (error) {
          if (!isMongoDuplicate(error)) throw error;
          table = await DataTable.findOne({ workspaceId: ws, name: tableName });
        }
      }
      if (!table) throw new StepError("The table could not be created", true);
      const cells = Object.fromEntries(
        Object.entries(asRecord(input.cells)).map(([key, value]) => [key, value == null ? "" : String(value)]),
      );
      const row = await createOnce({
        find: async () => TableRow.findOne({ runId: ctx.runId, nodeId: ctx.nodeId }).lean(),
        create: async () => TableRow.create({
          workspaceId: ws,
          tableId: table!._id,
          cells,
          runId: ctx.runId,
          nodeId: ctx.nodeId,
        }),
        isDuplicate: isMongoDuplicate,
      });
      const state = integrationState();
      let note = "Row saved to the in-app table.";
      let mode = "in-app";
      if (!state.sheets.configured) {
        note += " Google Sheets is not configured.";
      } else {
        const connection = await Connection.findOne({ workspaceId: ws, type: "sheets" }).lean();
        const config = asRecord(connection?.config);
        const appended = await appendSheet({
          sheetId: str(config.sheetId),
          tabName: str(config.tabName) || "Sheet1",
          values: Object.values(cells).map((value) => String(value ?? "")),
        });
        if (appended.ok) {
          mode = "sheets+in-app";
          note += " Also appended to Google Sheets.";
        } else if (appended.error === "not_configured") {
          note += " Google Sheets is not configured.";
        } else {
          note += ` Google Sheets did not take the row (${appended.error}). The in-app copy is kept.`;
        }
      }
      return { tableId: String(table._id), rowId: String(row._id), mode, note, cells };
    },

    async emailSend(ctx, input) {
      const kind = str(input.kind) || "notification";
      let to = str(input.to);
      if (to === "owner" || to === "workspace-owner") {
        const owner = await ownerUser(ws);
        to = owner?.email ?? "";
      }
      if (!to.includes("@")) throw new StepError("Missing email address", false);
      const subject = str(input.subject) || "(no subject)";
      const body = str(input.body);
      const state = integrationState();
      let message = await Outbox.findOne({ runId: ctx.runId, nodeId: ctx.nodeId });
      if (!message) {
        try {
          message = await Outbox.create({
            workspaceId: ws,
            to,
            subject,
            body,
            kind,
            status: state.email.configured ? "queued" : "delivered-in-app",
            provider: state.email.provider ?? "outbox",
            note: state.email.configured ? "Waiting on the email provider." : "Stored in the Outbox. No email provider is configured.",
            runId: ctx.runId,
            nodeId: ctx.nodeId,
          });
        } catch (error) {
          if (!isMongoDuplicate(error)) throw error;
          message = await Outbox.findOne({ runId: ctx.runId, nodeId: ctx.nodeId });
        }
      }
      if (!message) throw new StepError("The outbox row could not be saved", true);

      if (message.status === "sent" || message.status === "delivered-in-app") {
        await maybeRecordReply(ctx, kind, body);
        return outboxResult(message);
      }

      if (!state.email.configured) {
        message.status = "delivered-in-app";
        message.provider = "outbox";
        message.note = "Stored in the Outbox. No email provider is configured.";
        await message.save();
        await maybeRecordReply(ctx, kind, body);
        return outboxResult(message);
      }

      try {
        const delivered = await deliverEmail({ to, subject, body });
        message.status = "sent";
        message.provider = delivered.provider;
        message.note = delivered.note;
        await message.save();
        await maybeRecordReply(ctx, kind, body);
        return outboxResult(message);
      } catch (error) {
        message.status = "failed";
        message.note = error instanceof Error ? error.message : "The email provider failed";
        await message.save();
        throw new StepError(message.note, true);
      }
    },

    async emailStore(ctx, input) {
      const from = str(input.from);
      const subject = str(input.subject) || "(no subject)";
      const body = str(input.body);
      const doc = await createOnce({
        find: async () => EmailMessage.findOne({ runId: ctx.runId, nodeId: ctx.nodeId }).lean(),
        create: async () => EmailMessage.create({
          workspaceId: ws,
          from,
          subject,
          body,
          category: str(input.category) || "Other",
          priority: str(input.priority) || "low",
          extracted: asRecord(input.extracted),
          linkedType: str(input.linkedType),
          linkedId: str(input.linkedId),
          reviewed: false,
          runId: ctx.runId,
          nodeId: ctx.nodeId,
        }),
        isDuplicate: isMongoDuplicate,
      });
      return {
        emailId: String(doc._id),
        category: doc.category,
        priority: doc.priority,
        note: `Stored as ${doc.category}, ${doc.priority} priority`,
      };
    },

    async taskCreate(ctx, input) {
      const days = Number(input.dueDays ?? 1);
      const dueAt = new Date(ctx.now.getTime() + (Number.isFinite(days) ? days : 1) * 24 * 60 * 60 * 1000);
      const task = await createOnce({
        find: async () => Task.findOne({ runId: ctx.runId, nodeId: ctx.nodeId }).lean(),
        create: async () => Task.create({
          workspaceId: ws,
          title: str(input.title) || "Follow up",
          relatedType: str(input.relatedType),
          relatedId: str(input.relatedId),
          dueAt,
          done: false,
          runId: ctx.runId,
          nodeId: ctx.nodeId,
        }),
        isDuplicate: isMongoDuplicate,
      });
      return { taskId: String(task._id), dueAt: new Date(task.dueAt).toISOString(), title: task.title, note: "Follow-up task created" };
    },

    async reportGenerate(ctx, input) {
      const workspace = await Workspace.findById(ws).lean();
      const reportType = str(input.reportType) || "weekly-operations";
      const built = await buildWeeklyReport(workspaceId, ctx.now, workspace?.timezone || "UTC");
      const report = await createOnce({
        find: async () => Report.findOne({ runId: ctx.runId, nodeId: ctx.nodeId }).lean(),
        create: async () => Report.create({
          workspaceId: ws,
          type: reportType,
          title: built.title,
          periodStart: built.periodStart,
          periodEnd: built.periodEnd,
          summary: built.summary,
          data: built.data,
          runId: ctx.runId,
          nodeId: ctx.nodeId,
          generatedAt: ctx.now,
        }),
        isDuplicate: isMongoDuplicate,
      });
      return {
        reportId: String(report._id),
        title: report.title,
        summary: report.summary,
        periodLabel: report.title,
        note: "Report saved",
      };
    },

    async log(ctx, input) {
      const message = str(input.message) || "Workflow step reached.";
      const activity = await Activity.create({
        workspaceId: ws,
        actorType: "workflow",
        actorId: ctx.runId,
        actorName: "Workflow",
        entityType: "run",
        entityId: ctx.runId,
        action: "log",
        detail: message,
      });
      return { activityId: String(activity._id), message, note: message };
    },
  };
}

function leadResult(lead: { _id: unknown; score?: number | null; stage?: string | null }, created: boolean, ownerName: string) {
  return {
    leadId: String(lead._id),
    created,
    score: lead.score ?? 0,
    stage: lead.stage ?? "New",
    ownerName,
    note: created ? `Lead created, score ${lead.score ?? 0}` : `Existing lead updated, score ${lead.score ?? 0}`,
  };
}

async function personName(id: unknown): Promise<string> {
  if (!id) return "";
  const user = await User.findById(id).select("name").lean();
  return user?.name ?? "";
}

function outboxResult(message: { _id: unknown; status: string; provider: string; note?: string | null }) {
  return {
    outboxId: String(message._id),
    status: message.status,
    provider: message.provider,
    note: message.note || (message.status === "delivered-in-app" ? "Stored in the Outbox." : "Email recorded"),
  };
}

async function maybeRecordReply(ctx: StepContext, kind: string, body: string) {
  if (kind !== "support-reply") return;
  let conversationId = "";
  for (const output of Object.values(ctx.steps)) {
    const record = asRecord(output);
    if (typeof record.conversationId === "string" && record.conversationId) conversationId = record.conversationId;
  }
  if (!mongoose.isValidObjectId(conversationId)) return;
  const existing = await Message.findOne({ runId: ctx.runId, nodeId: ctx.nodeId });
  if (existing) return;
  const workspace = await Workspace.findById(ctx.workspaceId).lean();
  await Message.create({
    workspaceId: ctx.workspaceId,
    conversationId,
    author: "bot",
    authorName: workspace?.name ?? "Halyard",
    body,
    runId: ctx.runId,
    nodeId: ctx.nodeId,
  });
}
