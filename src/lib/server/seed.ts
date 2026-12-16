import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { DEMO_PASSWORD, DEMO_WEBHOOK_SECRET } from "@/lib/constants";
import { classifyEmail, classifySupport, extractFields, scoreLead } from "@/lib/engine/classify";
import { StepError } from "@/lib/engine/errors";
import { startRun } from "@/lib/engine/execute";
import { MemoryRunStore } from "@/lib/engine/store";
import { snapshotGraph } from "@/lib/engine/graph";
import { zonedParts, zonedTimeToUtc } from "@/lib/engine/schedule";
import { workflowTemplate, type TemplateKey } from "@/lib/engine/templates";
import type { Effects, Graph, RunRecord } from "@/lib/engine/types";
import { connectDB } from "@/lib/db";
import { hashSecret } from "@/lib/server/integrations";
import { MongoRunStore } from "@/lib/server/run-store";
import { triggerFields } from "@/lib/server/workflow-meta";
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
  Run,
  RunStep,
  TableRow,
  Task,
  User,
  WebhookKey,
  Workflow,
  WorkflowVersion,
  Workspace,
} from "@/lib/server/models";
import {
  CEDAR_LEADS,
  EMAIL_RULES,
  MARLOW_ARTICLES,
  MARLOW_EMAILS,
  MARLOW_LEADS,
  MARLOW_THREADS,
  OUTBOX_SEED,
  type LeadSeed,
} from "@/lib/server/demo-data";

const ARTICLES = MARLOW_ARTICLES.map((article, index) => ({ id: `article-${index}`, ...article }));

function daysAgo(days: number, hour: number, minute: number, timeZone: string): Date {
  const now = zonedParts(new Date(), timeZone);
  const civil = new Date(Date.UTC(now.year, now.month - 1, now.day - days));
  return zonedTimeToUtc(
    {
      year: civil.getUTCFullYear(),
      month: civil.getUTCMonth() + 1,
      day: civil.getUTCDate(),
      hour,
      minute,
    },
    timeZone,
  );
}

function historyEffects(ownerName: string, failAt?: "email" | "store"): Effects {
  return {
    async classify(_ctx, input) {
      const text = String(input.text ?? "");
      const result = input.mode === "support" ? classifySupport(text, ARTICLES) : classifyEmail(text, EMAIL_RULES);
      return { ...result };
    },
    async leadUpsert(_ctx, input) {
      return {
        leadId: "historical",
        created: true,
        score: scoreLead({
          email: String(input.email ?? ""),
          company: String(input.company ?? ""),
          phone: String(input.phone ?? ""),
          message: String(input.message ?? ""),
          source: String(input.source ?? ""),
        }),
        stage: "New",
        ownerName,
        note: "Lead saved",
      };
    },
    async supportOpen(_ctx, input) {
      return { conversationId: "historical", status: "Open", subject: String(input.subject ?? "Message"), note: "Conversation opened" };
    },
    async supportDraft(_ctx, input) {
      return {
        draft: "Hello,\n\nThanks for writing. A person will follow up if the article does not cover it.",
        articleId: String(input.articleId ?? ""),
        articleTitle: String(input.articleTitle ?? ""),
        conversationId: String(input.conversationId ?? ""),
        note: "Draft written",
      };
    },
    async supportUpdate(_ctx, input) {
      const assign = input.assign === true;
      return {
        conversationId: String(input.conversationId ?? ""),
        status: String(input.status ?? "Open"),
        assigneeName: assign ? ownerName : "",
        assigneeEmail: assign ? "operator@marlowfinch.demo" : "",
        note: assign ? `Assigned to ${ownerName}` : `Status set to ${String(input.status ?? "Open")}`,
      };
    },
    async tableRow() {
      return { tableId: "historical", rowId: "historical", mode: "in-app", note: "Row added. Sheets is not configured.", cells: {} };
    },
    async emailSend(_ctx, input) {
      if (failAt === "email") throw new StepError("The mail provider timed out before accepting the message", false);
      return {
        outboxId: "historical",
        status: "delivered-in-app",
        provider: "outbox",
        subject: String(input.subject ?? ""),
        note: "Stored in the Outbox. No email provider is configured.",
      };
    },
    async emailStore() {
      if (failAt === "store") throw new StepError("The processed email could not be saved", false);
      return { emailId: "historical", category: "Other", priority: "low", note: "Email stored" };
    },
    async taskCreate(_ctx, input) {
      return { taskId: "historical", dueAt: new Date().toISOString(), title: String(input.title ?? "Task"), note: "Follow-up task created" };
    },
    async reportGenerate() {
      return {
        reportId: "historical",
        title: "Weekly operations summary",
        summary: "Leads, conversations, and emails for the last seven days are in the report.",
        note: "Report saved",
      };
    },
    async log(_ctx, input) {
      const message = String(input.message ?? "Logged");
      return { activityId: "historical", message, note: message };
    },
  };
}

async function play(input: {
  workflowId: mongoose.Types.ObjectId;
  workspaceId: mongoose.Types.ObjectId;
  name: string;
  graph: Graph;
  versionId: string;
  triggerType: string;
  payload: Record<string, unknown>;
  key: string;
  when: Date;
  paused?: boolean;
  effects: Effects;
}): Promise<RunRecord | null> {
  const memory = new MemoryRunStore();
  const result = await startRun({
    store: memory,
    effects: input.effects,
    workflow: {
      id: String(input.workflowId),
      workspaceId: String(input.workspaceId),
      name: input.name,
      status: input.paused ? "paused" : "live",
    },
    graph: input.graph,
    version: { id: input.versionId, number: 1 },
    mode: "live",
    triggerType: input.triggerType,
    payload: input.payload,
    idempotencyKey: input.key,
    now: input.when,
    backoffMs: [0, 0],
    sleep: async () => {},
  });
  if (!result.run) return null;
  const mongo = new MongoRunStore();
  await mongo.insert(result.run);
  await mongo.update(result.run);
  return result.run;
}

async function recount(workflowId: mongoose.Types.ObjectId) {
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
    { $set: { stats: { total, succeeded, failed, skipped }, lastRunAt: last?.startedAt ?? null, lastRunStatus: last?.status ?? null } },
  );
}

async function publishTemplate(
  workspaceId: mongoose.Types.ObjectId,
  userId: mongoose.Types.ObjectId,
  key: TemplateKey,
) {
  const template = workflowTemplate(key);
  const graph = snapshotGraph(template.graph);
  const workflowId = new mongoose.Types.ObjectId();
  const versionId = `ver_${key}_${String(workspaceId).slice(-6)}`;
  const fields = triggerFields(graph);
  if (template.publish) {
    await WorkflowVersion.create({
      _id: versionId,
      workspaceId,
      workflowId,
      version: 1,
      graph,
      publishedBy: userId,
      publishedAt: new Date(),
    });
  }
  await Workflow.create({
    _id: workflowId,
    workspaceId,
    name: template.name,
    description: template.description,
    templateKey: template.key,
    status: template.publish ? "live" : "draft",
    triggerType: fields.triggerType,
    triggerKey: fields.triggerKey,
    draftGraph: graph,
    publishedVersionId: template.publish ? versionId : null,
  });
  return { workflowId, versionId, graph, template, fields };
}

async function stamp(model: { collection: mongoose.Collection }, id: unknown, when: Date) {
  await model.collection.updateOne({ _id: id as never }, { $set: { createdAt: when, updatedAt: when } });
}

export async function seedDemo(): Promise<string> {
  await connectDB();
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const marlow = await Workspace.findOneAndUpdate(
    { slug: "marlow-finch" },
    { name: "Marlow & Finch", slug: "marlow-finch", timezone: "Asia/Karachi", plan: "Team" },
    { upsert: true, new: true },
  );
  const cedar = await Workspace.findOneAndUpdate(
    { slug: "cedar-home" },
    { name: "Cedar Home Services", slug: "cedar-home", timezone: "America/Chicago", plan: "Starter" },
    { upsert: true, new: true },
  );
  const ids = [marlow._id, cedar._id];
  const where = { workspaceId: { $in: ids } };
  await Promise.all([
    User.deleteMany(where),
    Workflow.deleteMany(where),
    WorkflowVersion.deleteMany(where),
    Run.deleteMany(where),
    RunStep.deleteMany(where),
    Lead.deleteMany(where),
    Conversation.deleteMany(where),
    Message.deleteMany(where),
    Article.deleteMany(where),
    EmailRule.deleteMany(where),
    EmailMessage.deleteMany(where),
    DataTable.deleteMany(where),
    TableRow.deleteMany(where),
    Outbox.deleteMany(where),
    Task.deleteMany(where),
    Report.deleteMany(where),
    Connection.deleteMany(where),
    Activity.deleteMany(where),
    WebhookKey.deleteMany(where),
  ]);

  const helen = await User.create({ workspaceId: marlow._id, name: "Helen Marlow", email: "owner@marlowfinch.demo", role: "owner", passwordHash });
  const sami = await User.create({ workspaceId: marlow._id, name: "Sami Qureshi", email: "operator@marlowfinch.demo", role: "operator", passwordHash });
  await User.create({ workspaceId: marlow._id, name: "Ruth Ellison", email: "viewer@marlowfinch.demo", role: "viewer", passwordHash });
  const adeel = await User.create({ workspaceId: cedar._id, name: "Adeel Rahman", email: "owner@cedarhome.demo", role: "owner", passwordHash });

  for (const article of MARLOW_ARTICLES) {
    await Article.create({ workspaceId: marlow._id, ...article });
  }
  await Article.create({
    workspaceId: cedar._id,
    title: "Furnace short-cycling",
    keywords: ["short-cycling", "furnace", "no heat"],
    body: "If the furnace starts and stops within a few minutes, check the filter before calling. A packed filter is the usual cause in these buildings. If the filter is clean, book a morning slot. Do not reset the board more than once.",
  });
  await Article.create({
    workspaceId: cedar._id,
    title: "Replacing a water heater",
    keywords: ["water heater", "leak", "50 gallon"],
    body: "Shut the cold valve and leave a note on the closet door. A like-for-like 50 gallon replacement is a half day if the flue and pan are already there. If the pan is rusted through, that is a separate line.",
  });

  for (const [position, rule] of EMAIL_RULES.entries()) {
    await EmailRule.create({ workspaceId: marlow._id, ...rule, position });
  }
  const cedarRules = [
    { category: "Support", priority: "normal" as const, keywords: ["furnace", "leak", "water heater", "no heat", "drain"], position: 0 },
    { category: "Sales", priority: "normal" as const, keywords: ["maintenance plan", "estimate", "quote"], position: 1 },
    { category: "Billing", priority: "high" as const, keywords: ["invoice", "payment", "overdue"], position: 2 },
  ];
  for (const rule of cedarRules) await EmailRule.create({ workspaceId: cedar._id, ...rule });

  for (const workspaceId of ids) {
    await Connection.create({ workspaceId, type: "tables", config: { mode: "in-app" } });
    await Connection.create({ workspaceId, type: "sheets", config: { sheetId: "", tabName: "Sheet1" } });
    await Connection.create({ workspaceId, type: "email", config: {} });
  }
  await WebhookKey.create({
    workspaceId: marlow._id,
    label: "Yard office",
    prefix: `${DEMO_WEBHOOK_SECRET.slice(0, 16)}…`,
    hash: hashSecret(DEMO_WEBHOOK_SECRET),
  });

  const support = await publishTemplate(marlow._id, helen._id, "support-auto-reply");
  const leads = await publishTemplate(marlow._id, helen._id, "lead-intake");
  const email = await publishTemplate(marlow._id, helen._id, "email-processing");
  const weekly = await publishTemplate(marlow._id, helen._id, "weekly-report");
  await publishTemplate(marlow._id, helen._id, "quote-follow-up");
  const cedarLead = await publishTemplate(cedar._id, adeel._id, "lead-intake");

  const table = await DataTable.create({ workspaceId: marlow._id, name: "Lead register" });
  const cedarTable = await DataTable.create({ workspaceId: cedar._id, name: "Lead register" });

  async function seedLeads(
    workspaceId: mongoose.Types.ObjectId,
    rows: LeadSeed[],
    owners: { operator: mongoose.Types.ObjectId; owner: mongoose.Types.ObjectId },
    names: { operator: string; owner: string },
    tableId: mongoose.Types.ObjectId,
    zone: string,
  ) {
    for (const row of rows) {
      const when = daysAgo(row.daysAgo, 9 + (row.daysAgo % 6), 15, zone);
      const score = scoreLead(row);
      const lead = await Lead.create({
        workspaceId,
        name: row.name,
        email: row.email,
        company: row.company,
        phone: row.phone,
        message: row.message,
        source: row.source,
        score,
        stage: row.stage,
        ownerId: owners[row.owner],
      });
      await stamp(Lead, lead._id, when);
      await TableRow.create({
        workspaceId,
        tableId,
        cells: {
          Name: row.name,
          Email: row.email,
          Company: row.company,
          Phone: row.phone,
          Score: String(score),
          Source: row.source,
          Stage: row.stage,
        },
      });
      if (row.stage !== "New") {
        await Activity.create({
          workspaceId,
          actorType: "user",
          actorId: String(owners[row.owner]),
          actorName: names[row.owner],
          entityType: "lead",
          entityId: String(lead._id),
          action: "stage",
          detail: `New → ${row.stage}`,
        });
      }
    }
  }

  await seedLeads(marlow._id, MARLOW_LEADS, { operator: sami._id, owner: helen._id }, { operator: "Sami Qureshi", owner: "Helen Marlow" }, table._id, "Asia/Karachi");
  await seedLeads(cedar._id, CEDAR_LEADS, { operator: adeel._id, owner: adeel._id }, { operator: "Adeel Rahman", owner: "Adeel Rahman" }, cedarTable._id, "America/Chicago");

  for (const thread of MARLOW_THREADS) {
    const when = daysAgo(thread.daysAgo, 11, 40, "Asia/Karachi");
    const conversation = await Conversation.create({
      workspaceId: marlow._id,
      name: thread.name,
      email: thread.email,
      subject: thread.subject,
      status: thread.status,
      assigneeId: thread.status === "Open" ? sami._id : helen._id,
      tags: thread.tags,
      intent: thread.intent,
    });
    await stamp(Conversation, conversation._id, when);
    for (const message of thread.messages) {
      await Message.create({
        workspaceId: marlow._id,
        conversationId: conversation._id,
        author: message.author,
        authorName: message.author === "customer" ? thread.name : message.author === "operator" ? "Sami Qureshi" : "Halyard",
        body: message.body,
      });
    }
  }

  const furnace = await Conversation.create({
    workspaceId: cedar._id,
    name: "Marisol Vega",
    email: "marisol.vega@creekview.example",
    subject: "Building 2 furnace short-cycling",
    status: "Open",
    assigneeId: adeel._id,
    tags: ["furnace"],
    intent: "Furnace short-cycling",
  });
  await Message.create({
    workspaceId: cedar._id,
    conversationId: furnace._id,
    author: "customer",
    authorName: "Marisol Vega",
    body: "Building 2 is short-cycling again. Floors 3 and 4 have no steady heat. The filter was changed last Tuesday.",
  });

  for (const [index, row] of MARLOW_EMAILS.entries()) {
    const [from, subject, body, category, priority] = row;
    const when = daysAgo(index % 12, 8 + (index % 8), 5, "Asia/Karachi");
    const saved = await EmailMessage.create({
      workspaceId: marlow._id,
      from,
      subject,
      body,
      category,
      priority,
      extracted: extractFields(`${subject}\n${body}`),
      reviewed: index % 4 === 0,
    });
    await stamp(EmailMessage, saved._id, when);
  }

  for (const item of OUTBOX_SEED) {
    await Outbox.create({
      workspaceId: marlow._id,
      ...item,
      status: "delivered-in-app",
      provider: "outbox",
      note: "Stored in the Outbox. No email provider is configured.",
    });
  }
  await Outbox.create({
    workspaceId: cedar._id,
    to: "owner@cedarhome.demo",
    subject: "New lead: Marisol Vega",
    body: "Marisol Vega at Creekview Apartments wrote about a furnace that is short-cycling in building 2.",
    kind: "lead-notification",
    status: "delivered-in-app",
    provider: "outbox",
    note: "Stored in the Outbox. No email provider is configured.",
  });

  const openTasks = [
    ["Follow up with Imran Bashir", 1, false],
    ["Follow up with Elena Voss about the June move", 2, false],
    ["Send Old Clifton the revised quote", -1, true],
    ["Call Salt Range about the packing-hall wall", 1, false],
    ["Close the faculty housing snagging list", -2, true],
  ] as const;
  for (const [title, due, done] of openTasks) {
    await Task.create({
      workspaceId: marlow._id,
      title,
      relatedType: "lead",
      dueAt: daysAgo(-due, 17, 0, "Asia/Karachi"),
      done,
    });
  }
  await Task.create({
    workspaceId: cedar._id,
    title: "Call Marisol Vega about building 2",
    relatedType: "lead",
    dueAt: daysAgo(-1, 9, 0, "America/Chicago"),
    done: false,
  });

  for (let week = 1; week <= 4; week += 1) {
    const end = daysAgo(week * 7, 8, 0, "Asia/Karachi");
    const start = daysAgo(week * 7 + 6, 8, 0, "Asia/Karachi");
    await Report.create({
      workspaceId: marlow._id,
      type: "weekly-operations",
      title: `Week of ${start.toLocaleDateString("en-GB", { timeZone: "Asia/Karachi", day: "numeric", month: "short" })}`,
      periodStart: start,
      periodEnd: end,
      summary: `${5 - week} new leads. ${4 - (week % 3)} conversations opened, 2 of them still waiting, 1 resolved. ${8 + week} emails processed. ${14 - week} runs succeeded, ${week === 2 ? 2 : 1} failed, 0 skipped.`,
      data: {
        leadsCreated: 6 - week,
        leadsByStage: { New: 8, Contacted: 7, Qualified: 5, Won: 3, Lost: 2 },
        conversationsOpened: 4,
        conversationsWaiting: 2,
        conversationsResolved: 1,
        emails: { Sales: 4, Support: 3, Billing: 2, Other: 1 },
        runsSucceeded: 14 - week,
        runsFailed: week === 2 ? 2 : 1,
        runsSkipped: 0,
      },
      generatedAt: end,
    });
  }
  await Report.create({
    workspaceId: cedar._id,
    type: "weekly-operations",
    title: "Week of 8 Dec",
    periodStart: daysAgo(13, 8, 0, "America/Chicago"),
    periodEnd: daysAgo(7, 8, 0, "America/Chicago"),
    summary: "2 new leads. 1 conversation opened and still open. 4 runs succeeded, 0 failed, 0 skipped.",
    data: {
      leadsCreated: 2,
      leadsByStage: { New: 1, Contacted: 1, Qualified: 1, Lost: 1 },
      conversationsOpened: 1,
      conversationsWaiting: 0,
      conversationsResolved: 0,
      emails: {},
      runsSucceeded: 4,
      runsFailed: 0,
      runsSkipped: 0,
    },
    generatedAt: daysAgo(7, 8, 0, "America/Chicago"),
  });

  const marlowEffects = historyEffects("Sami Qureshi");
  const failEmail = historyEffects("Sami Qureshi", "email");
  let n = 0;
  for (const lead of MARLOW_LEADS) {
    n += 1;
    const fail = n === 4 || n === 17;
    await play({
      workflowId: leads.workflowId,
      workspaceId: marlow._id,
      name: leads.template.name,
      graph: leads.graph,
      versionId: leads.versionId,
      triggerType: "form",
      payload: fail && n === 4
        ? { name: "Front desk walk-in", company: "Not given", message: "Asked for a survey and left no email.", source: "lead-form" }
        : { name: lead.name, email: lead.email, company: lead.company, phone: lead.phone, message: lead.message, source: lead.source },
      key: `hist:lead:${n}`,
      when: daysAgo(Math.min(13, lead.daysAgo), 10, n % 50, "Asia/Karachi"),
      effects: fail ? failEmail : marlowEffects,
    });
  }

  for (const [index, thread] of MARLOW_THREADS.entries()) {
    await play({
      workflowId: support.workflowId,
      workspaceId: marlow._id,
      name: support.template.name,
      graph: support.graph,
      versionId: support.versionId,
      triggerType: "form",
      payload: { name: thread.name, email: thread.email, message: thread.messages[0]?.body ?? thread.subject, source: "support-widget" },
      key: `hist:support:${index}`,
      when: daysAgo(Math.min(13, thread.daysAgo), 12, index % 40, "Asia/Karachi"),
      effects: index === 6 ? failEmail : marlowEffects,
    });
  }

  await play({
    workflowId: support.workflowId,
    workspaceId: marlow._id,
    name: support.template.name,
    graph: support.graph,
    versionId: support.versionId,
    triggerType: "form",
    payload: { name: "Paused check", email: "paused@marlowfinch.example", message: "This arrived while the workflow was paused.", source: "support-widget" },
    key: "hist:support:paused",
    when: daysAgo(9, 16, 5, "Asia/Karachi"),
    paused: true,
    effects: marlowEffects,
  });

  for (const [index, row] of MARLOW_EMAILS.entries()) {
    if (index % 2 === 1) continue;
    const [from, subject, body] = row;
    await play({
      workflowId: email.workflowId,
      workspaceId: marlow._id,
      name: email.template.name,
      graph: email.graph,
      versionId: email.versionId,
      triggerType: "email",
      payload: { from, subject, body },
      key: `hist:email:${index}`,
      when: daysAgo(index % 10, 15, index % 30, "Asia/Karachi"),
      effects: index === 10 ? historyEffects("Sami Qureshi", "store") : marlowEffects,
    });
  }

  for (let week = 1; week <= 4; week += 1) {
    await play({
      workflowId: weekly.workflowId,
      workspaceId: marlow._id,
      name: weekly.template.name,
      graph: weekly.graph,
      versionId: weekly.versionId,
      triggerType: "schedule",
      payload: { source: "schedule", week },
      key: `hist:weekly:${week}`,
      when: daysAgo(week * 7, 8, 0, "Asia/Karachi"),
      effects: marlowEffects,
    });
  }

  const retryScore = scoreLead({
    email: "farid.qadri@northline.example",
    company: "Northline Logistics",
    phone: "+92 21 3588 0190",
    message: "Second warehouse on the same Korangi site, 18 desks. The notify step failed last time.",
    source: "lead-form",
  });
  const farid = await Lead.create({
    workspaceId: marlow._id,
    name: "Farid Qadri",
    email: "farid.qadri@northline.example",
    company: "Northline Logistics",
    phone: "+92 21 3588 0190",
    message: "Second warehouse on the same Korangi site, 18 desks. The notify step failed last time.",
    source: "lead-form",
    score: retryScore,
    stage: "New",
    ownerId: sami._id,
  });
  const faridRow = await TableRow.create({
    workspaceId: marlow._id,
    tableId: table._id,
    cells: {
      Name: "Farid Qadri",
      Email: "farid.qadri@northline.example",
      Company: "Northline Logistics",
      Phone: "+92 21 3588 0190",
      Score: String(retryScore),
      Source: "lead-form",
      Stage: "New",
    },
  });
  const retryEffects: Effects = {
    ...historyEffects("Sami Qureshi"),
    async leadUpsert() {
      return { leadId: String(farid._id), created: true, score: retryScore, stage: "New", ownerName: "Sami Qureshi", note: "Lead saved" };
    },
    async tableRow() {
      return { tableId: String(table._id), rowId: String(faridRow._id), mode: "in-app", note: "Row added. Sheets is not configured.", cells: {} };
    },
    async emailSend() {
      throw new StepError("The mail provider timed out before accepting the message", false);
    },
  };
  const retryRun = await play({
    workflowId: leads.workflowId,
    workspaceId: marlow._id,
    name: leads.template.name,
    graph: leads.graph,
    versionId: leads.versionId,
    triggerType: "form",
    payload: {
      name: "Farid Qadri",
      email: "farid.qadri@northline.example",
      company: "Northline Logistics",
      phone: "+92 21 3588 0190",
      message: "Second warehouse on the same Korangi site, 18 desks. The notify step failed last time.",
      source: "lead-form",
    },
    key: "hist:lead:retry-farid",
    when: daysAgo(1, 16, 20, "Asia/Karachi"),
    effects: retryEffects,
  });
  if (retryRun) {
    await Lead.updateOne({ _id: farid._id }, { $set: { createdByRunId: retryRun.id, sourceNodeId: "n_lead" } });
    await TableRow.updateOne({ _id: faridRow._id }, { $set: { runId: retryRun.id, nodeId: "n_row" } });
  }

  for (const [index, lead] of CEDAR_LEADS.entries()) {
    await play({
      workflowId: cedarLead.workflowId,
      workspaceId: cedar._id,
      name: cedarLead.template.name,
      graph: cedarLead.graph,
      versionId: cedarLead.versionId,
      triggerType: "form",
      payload: index === 3
        ? { name: "Front desk", company: "Walk-in", message: "No email left at the counter.", source: "lead-form" }
        : { name: lead.name, email: lead.email, company: lead.company, phone: lead.phone, message: lead.message, source: lead.source },
      key: `hist:cedar:${index}`,
      when: daysAgo(lead.daysAgo, 9, 10, "America/Chicago"),
      effects: historyEffects("Adeel Rahman"),
    });
  }
  await play({
    workflowId: cedarLead.workflowId,
    workspaceId: cedar._id,
    name: cedarLead.template.name,
    graph: cedarLead.graph,
    versionId: cedarLead.versionId,
    triggerType: "form",
    payload: { name: "Greg Polanski", email: "greg.polanski@polanski.example", company: "Polanski Family", phone: "+1 773 555 0190", message: "Water heater leaked into the utility closet.", source: "lead-form" },
    key: "hist:cedar:extra",
    when: daysAgo(0, 8, 40, "America/Chicago"),
    effects: historyEffects("Adeel Rahman"),
  });

  for (const id of [support.workflowId, leads.workflowId, email.workflowId, weekly.workflowId, cedarLead.workflowId]) {
    await recount(id);
  }

  const runCount = await Run.countDocuments({ workspaceId: { $in: ids } });
  return `Seeded Marlow & Finch and Cedar Home Services. ${runCount} runs. Password ${DEMO_PASSWORD}. Webhook key ${DEMO_WEBHOOK_SECRET}.`;
}
