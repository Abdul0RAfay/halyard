import { scheduleFromNodeData, scheduleLabel } from "./schedule";
import type { NodeType, WfNode } from "./types";

export type PaletteItem = {
  type: NodeType;
  group: "Trigger" | "Logic" | "Records" | "Messages";
  title: string;
  blurb: string;
};

export const PALETTE: PaletteItem[] = [
  { type: "trigger", group: "Trigger", title: "Trigger", blurb: "How a run starts" },
  { type: "condition", group: "Logic", title: "Condition", blurb: "Yes or no, one path" },
  { type: "classify", group: "Logic", title: "Classify", blurb: "Keywords, category, priority" },
  { type: "validate", group: "Logic", title: "Check a field", blurb: "Stop the run when it is missing" },
  { type: "wait", group: "Logic", title: "Wait", blurb: "Continue later, do not hold the request" },
  { type: "lead.upsert", group: "Records", title: "Lead", blurb: "Create or update by email" },
  { type: "support.open", group: "Records", title: "Conversation", blurb: "Open a support thread" },
  { type: "support.draft", group: "Records", title: "Draft reply", blurb: "Write from the matched article" },
  { type: "support.update", group: "Records", title: "Update conversation", blurb: "Status or assignment" },
  { type: "table.row", group: "Records", title: "Add table row", blurb: "In-app table, and Sheets if connected" },
  { type: "task.create", group: "Records", title: "Task", blurb: "A follow-up with a due date" },
  { type: "report.generate", group: "Records", title: "Report", blurb: "Summarise the last 7 days" },
  { type: "email.store", group: "Records", title: "Store email", blurb: "Category and extracted fields" },
  { type: "email.send", group: "Messages", title: "Send email", blurb: "Outbox, or a provider when connected" },
  { type: "log", group: "Messages", title: "Log", blurb: "A line on the activity trail" },
];

export function defaultNodeData(type: NodeType): Record<string, unknown> & { label: string } {
  switch (type) {
    case "trigger":
      return { label: "Manual trigger", triggerKind: "manual" };
    case "condition":
      return { label: "Condition", left: "payload.email", op: "exists" };
    case "classify":
      return { label: "Classify", mode: "email", source: ["payload.subject", "payload.body"] };
    case "validate":
      return { label: "Check the email", field: "payload.email", message: "Missing email address", check: "email" };
    case "lead.upsert":
      return { label: "Create or update the lead" };
    case "support.open":
      return { label: "Open the conversation" };
    case "support.draft":
      return { label: "Draft a reply" };
    case "support.update":
      return { label: "Update the conversation", status: "Open", assign: false };
    case "table.row":
      return {
        label: "Add a row",
        tableName: "Lead register",
        cells: { Name: "{{payload.name}}", Email: "{{payload.email}}", Note: "{{payload.message}}" },
      };
    case "email.send":
      return { label: "Send an email", to: "owner", subject: "Notification", body: "{{payload.message}}", kind: "notification" };
    case "email.store":
      return { label: "Store the email" };
    case "task.create":
      return { label: "Create a task", title: "Follow up with {{payload.name}}", dueDays: 1, relatedType: "lead", relatedId: "" };
    case "report.generate":
      return { label: "Weekly summary", reportType: "weekly-operations" };
    case "wait":
      return { label: "Wait", amount: 1, unit: "hours" };
    case "log":
      return { label: "Log a note", message: "Run reached this step." };
    default:
      return { label: "Step" };
  }
}

export function nodeSummary(node: WfNode, timeZone?: string): string {
  const data = node.data;
  switch (node.type) {
    case "trigger": {
      const kind = String(data.triggerKind ?? "manual");
      if (kind === "form") return `Form · ${String(data.formKey ?? "lead")}`;
      if (kind === "schedule") {
        const spec = scheduleFromNodeData(data);
        return spec ? scheduleLabel(spec, timeZone) : "Schedule";
      }
      if (kind === "email") return "Incoming email";
      if (kind === "webhook") return "Inbound webhook";
      return "Manual run";
    }
    case "condition": {
      const op = String(data.op ?? "");
      const right = op === "exists" || op === "empty" ? "" : ` ${String(data.right ?? "")}`;
      return `${String(data.left ?? "field")} ${op}${right}`.trim();
    }
    case "classify":
      return data.mode === "support" ? "Match a help article" : "Category and priority";
    case "validate":
      return String(data.message ?? "Check a field");
    case "lead.upsert":
      return "Create or update by email";
    case "support.open":
      return "Open a conversation";
    case "support.draft":
      return "Draft from the matched article";
    case "support.update":
      return data.assign === true || data.assign === "true" ? `Assign · ${String(data.status || "Open")}` : `Status · ${String(data.status || "Open")}`;
    case "table.row":
      return String(data.tableName ?? "Table");
    case "email.send":
      return String(data.subject ?? "Send a message");
    case "email.store":
      return "Save category and extracted fields";
    case "task.create":
      return String(data.title ?? "Task");
    case "report.generate":
      return "Last 7 days";
    case "wait":
      return `Wait ${String(data.amount ?? "")} ${String(data.unit ?? "")}`.trim();
    case "log":
      return String(data.message ?? "Activity log");
    default:
      return "";
  }
}

export const COMPARE_OPTIONS = [
  { value: "eq", label: "equals" },
  { value: "neq", label: "does not equal" },
  { value: "contains", label: "contains" },
  { value: "gt", label: "is greater than" },
  { value: "gte", label: "is at least" },
  { value: "lt", label: "is less than" },
  { value: "lte", label: "is at most" },
  { value: "exists", label: "is present" },
  { value: "empty", label: "is empty" },
] as const;
