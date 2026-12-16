import mongoose, { Schema, type Model } from "mongoose";
import type { Graph } from "@/lib/engine/types";

const options = { timestamps: true };

function define(definition: object, schemaOptions: object = options): Schema {
  return new (Schema as unknown as new (definition: object, options?: object) => Schema)(definition, schemaOptions);
}

function model<T>(name: string, schema: Schema): Model<T> {
  const existing = (mongoose.models as Record<string, Model<T> | undefined>)[name];
  if (existing) return existing;
  const create = mongoose.model as unknown as (modelName: string, modelSchema: Schema) => Model<T>;
  return create(name, schema);
}

const WorkspaceSchema = define(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    timezone: { type: String, required: true },
    plan: { type: String, required: true },
  },
  options,
);

const UserSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true },
    passwordHash: { type: String, required: true },
    role: { type: String, enum: ["owner", "operator", "viewer"], required: true },
  },
  options,
);

const WorkflowSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, required: true },
    description: { type: String, default: "" },
    templateKey: { type: String, default: "" },
    status: { type: String, enum: ["draft", "live", "paused", "archived"], default: "draft", index: true },
    triggerType: { type: String, default: "manual", index: true },
    triggerKey: { type: String, default: "manual" },
    draftGraph: { type: Schema.Types.Mixed, required: true },
    publishedVersionId: { type: String, default: null },
    lastRunAt: { type: Date, default: null },
    lastRunStatus: { type: String, default: null },
    stats: {
      total: { type: Number, default: 0 },
      succeeded: { type: Number, default: 0 },
      failed: { type: Number, default: 0 },
      skipped: { type: Number, default: 0 },
    },
    deletedAt: { type: Date, default: null },
  },
  options,
);
WorkflowSchema.index({ workspaceId: 1, triggerType: 1, triggerKey: 1, status: 1 });

const VersionSchema = define(
  {
    _id: { type: String, required: true },
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    workflowId: { type: Schema.Types.ObjectId, required: true, index: true },
    version: { type: Number, required: true },
    graph: { type: Schema.Types.Mixed, required: true },
    publishedBy: { type: Schema.Types.ObjectId, required: true },
    publishedAt: { type: Date, required: true },
  },
  options,
);

const RunSchema = define(
  {
    _id: { type: String, required: true },
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    workflowId: { type: Schema.Types.ObjectId, required: true, index: true },
    workflowName: { type: String, required: true },
    versionId: { type: String, default: null },
    version: { type: Number, default: null },
    triggerType: { type: String, required: true },
    triggerPayload: { type: Schema.Types.Mixed, default: {} },
    idempotencyKey: { type: String, required: true },
    status: { type: String, required: true, index: true },
    isTest: { type: Boolean, default: false },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
    error: { type: String, default: null },
    failedNodeId: { type: String, default: null },
    resumeAt: { type: Date, default: null },
    skipReason: { type: String, default: null },
    lockId: { type: String, default: null },
    lockUntil: { type: Date, default: null },
  },
  options,
);
RunSchema.index({ workflowId: 1, idempotencyKey: 1 }, { unique: true });
RunSchema.index({ workspaceId: 1, startedAt: -1 });
RunSchema.index({ status: 1, resumeAt: 1 });

const RunStepSchema = define(
  {
    _id: { type: String, required: true },
    workspaceId: { type: Schema.Types.ObjectId, required: true },
    runId: { type: String, required: true },
    nodeId: { type: String, required: true },
    nodeType: { type: String, required: true },
    label: { type: String, required: true },
    status: { type: String, required: true },
    attempt: { type: Number, default: 0 },
    input: { type: Schema.Types.Mixed, default: null },
    output: { type: Schema.Types.Mixed, default: null },
    error: { type: String, default: null },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
  },
  options,
);
RunStepSchema.index({ runId: 1, nodeId: 1 }, { unique: true });

const LeadSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, required: true },
    email: { type: String, required: true },
    company: { type: String, default: "" },
    phone: { type: String, default: "" },
    message: { type: String, default: "" },
    source: { type: String, default: "" },
    score: { type: Number, default: 0 },
    stage: { type: String, default: "New", index: true },
    ownerId: { type: Schema.Types.ObjectId, default: null },
    createdByRunId: { type: String, default: null },
    sourceNodeId: { type: String, default: null },
  },
  options,
);
LeadSchema.index({ workspaceId: 1, email: 1 }, { unique: true });
LeadSchema.index(
  { createdByRunId: 1, sourceNodeId: 1 },
  { unique: true, partialFilterExpression: { createdByRunId: { $type: "string" }, sourceNodeId: { $type: "string" } } },
);

const ConversationSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, required: true },
    email: { type: String, required: true },
    subject: { type: String, required: true },
    status: { type: String, default: "Open", index: true },
    assigneeId: { type: Schema.Types.ObjectId, default: null },
    tags: { type: [String], default: [] },
    intent: { type: String, default: "" },
    createdByRunId: { type: String, default: null },
    sourceNodeId: { type: String, default: null },
  },
  options,
);
ConversationSchema.index(
  { createdByRunId: 1, sourceNodeId: 1 },
  { unique: true, partialFilterExpression: { createdByRunId: { $type: "string" }, sourceNodeId: { $type: "string" } } },
);

const MessageSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    conversationId: { type: Schema.Types.ObjectId, required: true, index: true },
    author: { type: String, enum: ["customer", "bot", "operator"], required: true },
    authorName: { type: String, required: true },
    body: { type: String, required: true },
    runId: { type: String, default: null },
    nodeId: { type: String, default: null },
  },
  options,
);
MessageSchema.index(
  { runId: 1, nodeId: 1 },
  { unique: true, partialFilterExpression: { runId: { $type: "string" }, nodeId: { $type: "string" } } },
);

const ArticleSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    keywords: { type: [String], default: [] },
  },
  options,
);

const EmailRuleSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    category: { type: String, required: true },
    priority: { type: String, enum: ["low", "normal", "high"], required: true },
    keywords: { type: [String], default: [] },
    position: { type: Number, default: 0 },
  },
  options,
);

const EmailSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    from: { type: String, required: true },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    category: { type: String, default: "Other" },
    priority: { type: String, default: "low" },
    extracted: { type: Schema.Types.Mixed, default: {} },
    linkedType: { type: String, default: "" },
    linkedId: { type: String, default: "" },
    reviewed: { type: Boolean, default: false },
    runId: { type: String, default: null },
    nodeId: { type: String, default: null },
  },
  options,
);
EmailSchema.index(
  { runId: 1, nodeId: 1 },
  { unique: true, partialFilterExpression: { runId: { $type: "string" }, nodeId: { $type: "string" } } },
);

const TableSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    name: { type: String, required: true },
  },
  options,
);
TableSchema.index({ workspaceId: 1, name: 1 }, { unique: true });

const TableRowSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    tableId: { type: Schema.Types.ObjectId, required: true, index: true },
    cells: { type: Schema.Types.Mixed, default: {} },
    runId: { type: String, default: null },
    nodeId: { type: String, default: null },
  },
  options,
);
TableRowSchema.index(
  { runId: 1, nodeId: 1 },
  { unique: true, partialFilterExpression: { runId: { $type: "string" }, nodeId: { $type: "string" } } },
);

const OutboxSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    to: { type: String, required: true },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    kind: { type: String, default: "notification" },
    status: { type: String, default: "delivered-in-app" },
    provider: { type: String, default: "outbox" },
    note: { type: String, default: "" },
    runId: { type: String, default: null },
    nodeId: { type: String, default: null },
  },
  options,
);
OutboxSchema.index(
  { runId: 1, nodeId: 1 },
  { unique: true, partialFilterExpression: { runId: { $type: "string" }, nodeId: { $type: "string" } } },
);

const TaskSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    title: { type: String, required: true },
    relatedType: { type: String, default: "" },
    relatedId: { type: String, default: "" },
    dueAt: { type: Date, required: true },
    done: { type: Boolean, default: false },
    runId: { type: String, default: null },
    nodeId: { type: String, default: null },
  },
  options,
);
TaskSchema.index(
  { runId: 1, nodeId: 1 },
  { unique: true, partialFilterExpression: { runId: { $type: "string" }, nodeId: { $type: "string" } } },
);

const ReportSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    type: { type: String, required: true },
    title: { type: String, required: true },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    summary: { type: String, required: true },
    data: { type: Schema.Types.Mixed, default: {} },
    runId: { type: String, default: null },
    nodeId: { type: String, default: null },
    generatedAt: { type: Date, required: true },
  },
  options,
);
ReportSchema.index(
  { runId: 1, nodeId: 1 },
  { unique: true, partialFilterExpression: { runId: { $type: "string" }, nodeId: { $type: "string" } } },
);

const ConnectionSchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    type: { type: String, required: true },
    config: { type: Schema.Types.Mixed, default: {} },
  },
  options,
);
ConnectionSchema.index({ workspaceId: 1, type: 1 }, { unique: true });

const ActivitySchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    actorType: { type: String, required: true },
    actorId: { type: String, default: "" },
    actorName: { type: String, required: true },
    entityType: { type: String, required: true },
    entityId: { type: String, required: true },
    action: { type: String, required: true },
    detail: { type: String, default: "" },
  },
  options,
);
ActivitySchema.index({ workspaceId: 1, entityType: 1, entityId: 1, createdAt: -1 });

const WebhookKeySchema = define(
  {
    workspaceId: { type: Schema.Types.ObjectId, required: true, index: true },
    label: { type: String, required: true },
    prefix: { type: String, required: true },
    hash: { type: String, required: true },
  },
  options,
);

type Id = mongoose.Types.ObjectId;
type Stamp = { _id: Id; createdAt: Date; updatedAt: Date };

export type WorkspaceDoc = Stamp & { name: string; slug: string; timezone: string; plan: string };
export type UserDoc = Stamp & { workspaceId: Id; name: string; email: string; passwordHash: string; role: "owner" | "operator" | "viewer" };
export type WorkflowDoc = Stamp & {
  workspaceId: Id;
  name: string;
  description: string;
  templateKey: string;
  status: "draft" | "live" | "paused" | "archived";
  triggerType: string;
  triggerKey: string;
  draftGraph: Graph;
  publishedVersionId: string | null;
  lastRunAt: Date | null;
  lastRunStatus: string | null;
  stats: { total: number; succeeded: number; failed: number; skipped: number };
  deletedAt: Date | null;
};
export type VersionDoc = Omit<Stamp, "_id"> & { _id: string; workspaceId: Id; workflowId: Id; version: number; graph: Graph; publishedBy: Id; publishedAt: Date };
export type RunDoc = Omit<Stamp, "_id"> & {
  _id: string;
  workspaceId: Id;
  workflowId: Id;
  workflowName: string;
  versionId: string | null;
  version: number | null;
  triggerType: string;
  triggerPayload: Record<string, unknown>;
  idempotencyKey: string;
  status: string;
  isTest: boolean;
  startedAt: Date | null;
  finishedAt: Date | null;
  error: string | null;
  failedNodeId: string | null;
  resumeAt: Date | null;
  skipReason: string | null;
  lockId: string | null;
  lockUntil: Date | null;
};
export type RunStepDoc = Omit<Stamp, "_id"> & {
  _id: string;
  workspaceId: Id;
  runId: string;
  nodeId: string;
  nodeType: string;
  label: string;
  status: string;
  attempt: number;
  input: unknown;
  output: unknown;
  error: string | null;
  startedAt: Date | null;
  finishedAt: Date | null;
};
export type LeadDoc = Stamp & {
  workspaceId: Id;
  name: string;
  email: string;
  company: string;
  phone: string;
  message: string;
  source: string;
  score: number;
  stage: string;
  ownerId: Id | null;
  createdByRunId: string | null;
  sourceNodeId: string | null;
};
export type ConversationDoc = Stamp & {
  workspaceId: Id;
  name: string;
  email: string;
  subject: string;
  status: string;
  assigneeId: Id | null;
  tags: string[];
  intent: string;
  createdByRunId: string | null;
  sourceNodeId: string | null;
};
export type MessageDoc = Stamp & {
  workspaceId: Id;
  conversationId: Id;
  author: "customer" | "bot" | "operator";
  authorName: string;
  body: string;
  runId: string | null;
  nodeId: string | null;
};
export type ArticleDoc = Stamp & { workspaceId: Id; title: string; body: string; keywords: string[] };
export type EmailRuleDoc = Stamp & { workspaceId: Id; category: string; priority: "low" | "normal" | "high"; keywords: string[]; position: number };
export type EmailDoc = Stamp & {
  workspaceId: Id;
  from: string;
  subject: string;
  body: string;
  category: string;
  priority: string;
  extracted: { phones?: string[]; references?: string[] };
  linkedType: string;
  linkedId: string;
  reviewed: boolean;
  runId: string | null;
  nodeId: string | null;
};
export type TableDoc = Stamp & { workspaceId: Id; name: string };
export type TableRowDoc = Stamp & { workspaceId: Id; tableId: Id; cells: Record<string, string>; runId: string | null; nodeId: string | null };
export type OutboxDoc = Stamp & {
  workspaceId: Id;
  to: string;
  subject: string;
  body: string;
  kind: string;
  status: string;
  provider: string;
  note: string;
  runId: string | null;
  nodeId: string | null;
};
export type TaskDoc = Stamp & {
  workspaceId: Id;
  title: string;
  relatedType: string;
  relatedId: string;
  dueAt: Date;
  done: boolean;
  runId: string | null;
  nodeId: string | null;
};
export type ReportDoc = Stamp & {
  workspaceId: Id;
  type: string;
  title: string;
  periodStart: Date;
  periodEnd: Date;
  summary: string;
  data: Record<string, unknown>;
  runId: string | null;
  nodeId: string | null;
  generatedAt: Date;
};
export type ConnectionDoc = Stamp & { workspaceId: Id; type: string; config: Record<string, unknown> };
export type ActivityDoc = Stamp & {
  workspaceId: Id;
  actorType: string;
  actorId: string;
  actorName: string;
  entityType: string;
  entityId: string;
  action: string;
  detail: string;
};
export type WebhookKeyDoc = Stamp & { workspaceId: Id; label: string; prefix: string; hash: string };

export const Workspace = model<WorkspaceDoc>("Workspace", WorkspaceSchema);
export const User = model<UserDoc>("User", UserSchema);
export const Workflow = model<WorkflowDoc>("Workflow", WorkflowSchema);
export const WorkflowVersion = model<VersionDoc>("WorkflowVersion", VersionSchema);
export const Run = model<RunDoc>("Run", RunSchema);
export const RunStep = model<RunStepDoc>("RunStep", RunStepSchema);
export const Lead = model<LeadDoc>("Lead", LeadSchema);
export const Conversation = model<ConversationDoc>("Conversation", ConversationSchema);
export const Message = model<MessageDoc>("Message", MessageSchema);
export const Article = model<ArticleDoc>("Article", ArticleSchema);
export const EmailRule = model<EmailRuleDoc>("EmailRule", EmailRuleSchema);
export const EmailMessage = model<EmailDoc>("EmailMessage", EmailSchema);
export const DataTable = model<TableDoc>("DataTable", TableSchema);
export const TableRow = model<TableRowDoc>("TableRow", TableRowSchema);
export const Outbox = model<OutboxDoc>("Outbox", OutboxSchema);
export const Task = model<TaskDoc>("Task", TaskSchema);
export const Report = model<ReportDoc>("Report", ReportSchema);
export const Connection = model<ConnectionDoc>("Connection", ConnectionSchema);
export const Activity = model<ActivityDoc>("Activity", ActivitySchema);
export const WebhookKey = model<WebhookKeyDoc>("WebhookKey", WebhookKeySchema);
