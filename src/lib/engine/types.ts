export const NODE_TYPES = [
  "trigger",
  "condition",
  "classify",
  "validate",
  "lead.upsert",
  "support.open",
  "support.draft",
  "support.update",
  "table.row",
  "email.send",
  "email.store",
  "task.create",
  "report.generate",
  "wait",
  "log",
] as const;

export type NodeType = (typeof NODE_TYPES)[number];

export type WfNode = {
  id: string;
  type: NodeType;
  position: { x: number; y: number };
  data: Record<string, unknown> & { label: string };
};

export type WfEdge = {
  id: string;
  source: string;
  target: string;
  sourceHandle?: string | null;
};

export type Graph = {
  nodes: WfNode[];
  edges: WfEdge[];
};

export type WorkflowStatus = "draft" | "live" | "paused" | "archived";

export type RunStatus = "queued" | "running" | "succeeded" | "failed" | "skipped" | "waiting";

export type StepStatus = "running" | "succeeded" | "failed" | "skipped" | "waiting";

export type StepRecord = {
  nodeId: string;
  nodeType: string;
  label: string;
  status: StepStatus;
  attempt: number;
  input: unknown;
  output: unknown;
  error: string | null;
  startedAt: string;
  finishedAt: string | null;
};

export type RunRecord = {
  id: string;
  workspaceId: string;
  workflowId: string;
  workflowName: string;
  versionId: string | null;
  version: number | null;
  triggerType: string;
  triggerPayload: Record<string, unknown>;
  idempotencyKey: string;
  status: RunStatus;
  isTest: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  error: string | null;
  failedNodeId: string | null;
  resumeAt: string | null;
  skipReason: string | null;
  steps: StepRecord[];
};

export type StepContext = {
  workspaceId: string;
  workflowId: string;
  runId: string;
  nodeId: string;
  payload: Record<string, unknown>;
  steps: Record<string, unknown>;
  now: Date;
  isTest: boolean;
};

export type EffectFn = (ctx: StepContext, input: Record<string, unknown>) => Promise<Record<string, unknown>>;

export type Effects = {
  classify: EffectFn;
  leadUpsert: EffectFn;
  supportOpen: EffectFn;
  supportDraft: EffectFn;
  supportUpdate: EffectFn;
  tableRow: EffectFn;
  emailSend: EffectFn;
  emailStore: EffectFn;
  taskCreate: EffectFn;
  reportGenerate: EffectFn;
  log: EffectFn;
};

export type GraphIssue = {
  nodeId: string | null;
  code: "trigger" | "unreachable" | "cycle" | "required" | "branch" | "edge" | "duplicate" | "type";
  field?: string;
  message: string;
};

export type ScheduleKind = "hourly" | "daily" | "weekly";

export type ScheduleSpec = {
  kind: ScheduleKind;
  minute: number;
  hour: number;
  weekday: number;
};

export type ClassifyResult = {
  category: string;
  intent: string;
  priority: "low" | "normal" | "high";
  confidence: number;
  matchedKeywords: string[];
  articleId: string | null;
  articleTitle: string | null;
  extracted: { phones: string[]; references: string[] };
  classifier: "rules";
  note: string;
};

export type EmailRule = {
  category: string;
  priority: "low" | "normal" | "high";
  keywords: string[];
};

export type ArticleMatch = {
  id: string;
  title: string;
  body: string;
  keywords: string[];
};
