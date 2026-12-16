import { findCycle, reachableFrom, triggerNode } from "./graph";
import { isBlank } from "./fields";
import { NODE_TYPES, type Graph, type GraphIssue, type NodeType } from "./types";

const FIELD_LABELS: Record<string, string> = {
  triggerKind: "Trigger",
  formKey: "Form",
  scheduleKind: "Schedule",
  left: "Field",
  op: "Comparison",
  right: "Value",
  source: "Text to classify",
  mode: "Classifier",
  field: "Field to check",
  message: "Message",
  tableName: "Table name",
  to: "To",
  subject: "Subject",
  body: "Body",
  title: "Title",
  reportType: "Report",
  amount: "Wait amount",
  unit: "Wait unit",
};

const REQUIRED: Partial<Record<NodeType, string[]>> = {
  trigger: ["triggerKind"],
  condition: ["left", "op"],
  classify: ["source", "mode"],
  validate: ["field", "message"],
  "table.row": ["tableName"],
  "email.send": ["to", "subject", "body"],
  "task.create": ["title"],
  "report.generate": ["reportType"],
  wait: ["amount", "unit"],
  log: ["message"],
};

const TRIGGER_KINDS = new Set(["form", "email", "schedule", "webhook", "manual"]);
const FORM_KEYS = new Set(["lead", "support", "contact"]);
const OPS = new Set(["eq", "neq", "contains", "gt", "gte", "lt", "lte", "exists", "empty"]);
const COMPARE_OPS = new Set(["eq", "neq", "contains", "gt", "gte", "lt", "lte"]);

function issue(partial: GraphIssue): GraphIssue {
  return partial;
}

function missing(field: string, value: unknown): boolean {
  if (field === "source" && Array.isArray(value)) return value.length === 0 || value.every((item) => isBlank(item));
  if (typeof value === "number") return !Number.isFinite(value);
  return isBlank(value);
}

export function validateGraph(graph: Graph): GraphIssue[] {
  const issues: GraphIssue[] = [];
  const ids = new Set<string>();

  for (const node of graph.nodes) {
    if (ids.has(node.id)) {
      issues.push(issue({
        nodeId: node.id,
        code: "duplicate",
        message: "Two steps share the same id.",
      }));
    }
    ids.add(node.id);
    if (!NODE_TYPES.includes(node.type)) {
      issues.push(issue({
        nodeId: node.id,
        code: "type",
        message: "This step type is not recognised.",
      }));
    }
  }

  for (const edge of graph.edges) {
    if (!ids.has(edge.source) || !ids.has(edge.target)) {
      issues.push(issue({
        nodeId: ids.has(edge.source) ? edge.source : null,
        code: "edge",
        message: "A connection points at a step that is not on the canvas.",
      }));
    }
  }

  const triggers = graph.nodes.filter((node) => node.type === "trigger");
  if (triggers.length === 0) {
    issues.push(issue({
      nodeId: null,
      code: "trigger",
      message: "Add a trigger. A workflow needs exactly one.",
    }));
  }
  if (triggers.length > 1) {
    for (const trigger of triggers.slice(1)) {
      issues.push(issue({
        nodeId: trigger.id,
        code: "trigger",
        message: "Only one trigger is allowed.",
      }));
    }
  }

  const trigger = triggerNode(graph);
  if (trigger) {
    const reachable = reachableFrom(graph, [trigger.id]);
    for (const node of graph.nodes) {
      if (!reachable.has(node.id)) {
        issues.push(issue({
          nodeId: node.id,
          code: "unreachable",
          message: "Nothing leads to this step. Connect it back to the trigger.",
        }));
      }
    }
  }

  const cycle = findCycle(graph);
  if (cycle) {
    for (const nodeId of cycle) {
      issues.push(issue({
        nodeId,
        code: "cycle",
        message: "This step sits in a loop. Remove the connection that leads back.",
      }));
    }
  }

  for (const node of graph.nodes) {
    if (!NODE_TYPES.includes(node.type)) continue;
    const required = REQUIRED[node.type] ?? [];
    for (const field of required) {
      if (missing(field, node.data[field])) {
        issues.push(issue({
          nodeId: node.id,
          code: "required",
          field,
          message: `${FIELD_LABELS[field] ?? field} is required.`,
        }));
      }
    }
    issues.push(...extraIssues(node, graph));
  }

  return issues;
}

function extraIssues(node: Graph["nodes"][number], graph: Graph): GraphIssue[] {
  const found: GraphIssue[] = [];
  const data = node.data;

  if (node.type === "trigger") {
    const kind = String(data.triggerKind ?? "");
    if (!isBlank(kind) && !TRIGGER_KINDS.has(kind)) {
      found.push(issue({ nodeId: node.id, code: "required", field: "triggerKind", message: "Choose a trigger type." }));
    }
    if (kind === "form" && !FORM_KEYS.has(String(data.formKey ?? ""))) {
      found.push(issue({ nodeId: node.id, code: "required", field: "formKey", message: "Choose which form starts this workflow." }));
    }
    if (kind === "schedule") {
      const scheduleKind = String(data.scheduleKind ?? "");
      if (!["hourly", "daily", "weekly"].includes(scheduleKind)) {
        found.push(issue({ nodeId: node.id, code: "required", field: "scheduleKind", message: "Choose hourly, daily, or weekly." }));
      }
      const minute = Number(data.minute ?? 0);
      const hour = Number(data.hour ?? 0);
      const weekday = Number(data.weekday ?? 1);
      if (!Number.isInteger(minute) || minute < 0 || minute > 59) {
        found.push(issue({ nodeId: node.id, code: "required", field: "minute", message: "Minute must be between 0 and 59." }));
      }
      if (scheduleKind !== "hourly" && (!Number.isInteger(hour) || hour < 0 || hour > 23)) {
        found.push(issue({ nodeId: node.id, code: "required", field: "hour", message: "Hour must be between 0 and 23." }));
      }
      if (scheduleKind === "weekly" && (!Number.isInteger(weekday) || weekday < 0 || weekday > 6)) {
        found.push(issue({ nodeId: node.id, code: "required", field: "weekday", message: "Choose a day of the week." }));
      }
    }
  }

  if (node.type === "condition") {
    const op = String(data.op ?? "");
    if (!isBlank(op) && !OPS.has(op)) {
      found.push(issue({ nodeId: node.id, code: "required", field: "op", message: "Choose a comparison." }));
    }
    if (COMPARE_OPS.has(op) && isBlank(data.right) && data.right !== 0) {
      found.push(issue({ nodeId: node.id, code: "required", field: "right", message: "Value is required." }));
    }
    const yes = graph.edges.filter((edge) => edge.source === node.id && edge.sourceHandle === "yes");
    const no = graph.edges.filter((edge) => edge.source === node.id && edge.sourceHandle === "no");
    const bare = graph.edges.filter((edge) => edge.source === node.id && edge.sourceHandle !== "yes" && edge.sourceHandle !== "no");
    if (yes.length !== 1 || no.length !== 1 || bare.length > 0) {
      found.push(issue({
        nodeId: node.id,
        code: "branch",
        message: "Connect both the Yes and No paths. A condition takes one of them.",
      }));
    }
  }

  if (node.type === "classify") {
    const mode = String(data.mode ?? "");
    if (!isBlank(mode) && mode !== "support" && mode !== "email") {
      found.push(issue({ nodeId: node.id, code: "required", field: "mode", message: "Classifier must be support or email." }));
    }
  }

  if (node.type === "wait") {
    const amount = Number(data.amount);
    const unit = String(data.unit ?? "");
    if (!isBlank(data.amount) && (!Number.isFinite(amount) || amount < 0)) {
      found.push(issue({ nodeId: node.id, code: "required", field: "amount", message: "Wait amount must be zero or more." }));
    }
    if (!isBlank(unit) && !["minutes", "hours", "days"].includes(unit)) {
      found.push(issue({ nodeId: node.id, code: "required", field: "unit", message: "Wait must be minutes, hours, or days." }));
    }
  }

  if (node.type === "support.update" && isBlank(data.status) && data.assign !== true && data.assign !== "true") {
    found.push(issue({ nodeId: node.id, code: "required", field: "status", message: "Choose a status or turn assignment on." }));
  }

  return found;
}

export function issuesByNode(issues: GraphIssue[]): Map<string, GraphIssue[]> {
  const map = new Map<string, GraphIssue[]>();
  for (const item of issues) {
    if (!item.nodeId) continue;
    const list = map.get(item.nodeId) ?? [];
    list.push(item);
    map.set(item.nodeId, list);
  }
  return map;
}
