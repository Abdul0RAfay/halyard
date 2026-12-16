import type { Graph, WfEdge, WfNode, NodeType } from "./types";

export type TemplateKey = "support-auto-reply" | "lead-intake" | "email-processing" | "weekly-report" | "quote-follow-up";

export type WorkflowTemplate = {
  key: TemplateKey;
  name: string;
  description: string;
  publish: boolean;
  graph: Graph;
};

function node(id: string, type: NodeType, x: number, y: number, data: Record<string, unknown> & { label: string }): WfNode {
  return { id, type, position: { x, y }, data };
}

function edge(source: string, target: string, handle?: string): WfEdge {
  return {
    id: handle ? `${source}-${handle}-${target}` : `${source}-${target}`,
    source,
    target,
    sourceHandle: handle ?? null,
  };
}

export function supportAutoReply(): Graph {
  return {
    nodes: [
      node("n_trigger", "trigger", 320, 0, {
        label: "Support form",
        triggerKind: "form",
        formKey: "support",
      }),
      node("n_classify", "classify", 320, 140, {
        label: "Match a help article",
        mode: "support",
        source: "payload.message",
      }),
      node("n_open", "support.open", 320, 280, {
        label: "Open the conversation",
        name: "{{payload.name}}",
        email: "{{payload.email}}",
        message: "{{payload.message}}",
        intent: "{{steps.n_classify.intent}}",
        subject: "{{payload.message}}",
      }),
      node("n_draft", "support.draft", 320, 420, {
        label: "Draft a reply",
        conversationId: "{{steps.n_open.conversationId}}",
        articleId: "{{steps.n_classify.articleId}}",
        articleTitle: "{{steps.n_classify.articleTitle}}",
        customerName: "{{payload.name}}",
      }),
      node("n_confidence", "condition", 320, 560, {
        label: "Strong article match?",
        left: "steps.n_classify.confidence",
        op: "gte",
        right: "0.6",
      }),
      node("n_send_reply", "email.send", 40, 740, {
        label: "Send the reply",
        to: "{{payload.email}}",
        subject: "Re: your message",
        body: "{{steps.n_draft.draft}}",
        kind: "support-reply",
      }),
      node("n_waiting", "support.update", 40, 880, {
        label: "Mark waiting",
        conversationId: "{{steps.n_open.conversationId}}",
        status: "Waiting",
        assign: false,
      }),
      node("n_assign", "support.update", 600, 740, {
        label: "Assign an operator",
        conversationId: "{{steps.n_open.conversationId}}",
        status: "Open",
        assign: true,
      }),
      node("n_notify", "email.send", 600, 880, {
        label: "Tell the assignee",
        to: "{{steps.n_assign.assigneeEmail}}",
        subject: "A support conversation needs a person",
        body: "{{payload.name}} wrote:\n\n{{payload.message}}\n\nThe article match was not strong enough to reply on its own.",
        kind: "support-escalation",
      }),
      node("n_log", "log", 320, 1040, {
        label: "Log the outcome",
        message: "Support run for {{payload.email}} finished on the {{steps.n_confidence.note}} path.",
      }),
    ],
    edges: [
      edge("n_trigger", "n_classify"),
      edge("n_classify", "n_open"),
      edge("n_open", "n_draft"),
      edge("n_draft", "n_confidence"),
      edge("n_confidence", "n_send_reply", "yes"),
      edge("n_send_reply", "n_waiting"),
      edge("n_waiting", "n_log"),
      edge("n_confidence", "n_assign", "no"),
      edge("n_assign", "n_notify"),
      edge("n_notify", "n_log"),
    ],
  };
}

export function leadIntake(): Graph {
  return {
    nodes: [
      node("n_trigger", "trigger", 320, 0, {
        label: "Lead form",
        triggerKind: "form",
        formKey: "lead",
      }),
      node("n_validate", "validate", 320, 140, {
        label: "Check the email",
        field: "payload.email",
        message: "Missing email address",
        check: "email",
      }),
      node("n_lead", "lead.upsert", 320, 280, {
        label: "Create or update the lead",
        name: "{{payload.name}}",
        email: "{{payload.email}}",
        company: "{{payload.company}}",
        phone: "{{payload.phone}}",
        message: "{{payload.message}}",
        source: "{{payload.source}}",
      }),
      node("n_row", "table.row", 320, 420, {
        label: "Add a register row",
        tableName: "Lead register",
        cells: {
          Name: "{{payload.name}}",
          Email: "{{payload.email}}",
          Company: "{{payload.company}}",
          Phone: "{{payload.phone}}",
          Score: "{{steps.n_lead.score}}",
          Source: "{{payload.source}}",
          Stage: "{{steps.n_lead.stage}}",
        },
      }),
      node("n_notify", "email.send", 320, 560, {
        label: "Tell the owner",
        to: "owner",
        subject: "New lead: {{payload.name}}",
        body: "{{payload.name}} at {{payload.company}} wrote:\n\n{{payload.message}}\n\nScore {{steps.n_lead.score}}. Stage {{steps.n_lead.stage}}.",
        kind: "lead-notification",
      }),
      node("n_task", "task.create", 320, 700, {
        label: "Follow up tomorrow",
        title: "Follow up with {{payload.name}}",
        dueDays: 1,
        relatedType: "lead",
        relatedId: "{{steps.n_lead.leadId}}",
      }),
    ],
    edges: [
      edge("n_trigger", "n_validate"),
      edge("n_validate", "n_lead"),
      edge("n_lead", "n_row"),
      edge("n_row", "n_notify"),
      edge("n_notify", "n_task"),
    ],
  };
}

export function emailProcessing(): Graph {
  return {
    nodes: [
      node("n_trigger", "trigger", 360, 0, {
        label: "Email received",
        triggerKind: "email",
      }),
      node("n_classify", "classify", 360, 130, {
        label: "Category and priority",
        mode: "email",
        source: ["payload.subject", "payload.body"],
      }),
      node("n_is_support", "condition", 360, 270, {
        label: "Support?",
        left: "steps.n_classify.category",
        op: "eq",
        right: "Support",
      }),
      node("n_open", "support.open", 40, 450, {
        label: "Open a conversation",
        name: "{{payload.from}}",
        email: "{{payload.from}}",
        message: "{{payload.subject}}\n\n{{payload.body}}",
        intent: "{{steps.n_classify.intent}}",
        subject: "{{payload.subject}}",
      }),
      node("n_is_sales", "condition", 360, 450, {
        label: "Sales?",
        left: "steps.n_classify.category",
        op: "eq",
        right: "Sales",
      }),
      node("n_lead", "lead.upsert", 360, 620, {
        label: "Create or update a lead",
        name: "{{payload.from}}",
        email: "{{payload.from}}",
        company: "",
        phone: "",
        message: "{{payload.subject}}\n\n{{payload.body}}",
        source: "email",
      }),
      node("n_is_billing", "condition", 700, 450, {
        label: "Billing?",
        left: "steps.n_classify.category",
        op: "eq",
        right: "Billing",
      }),
      node("n_notify", "email.send", 700, 620, {
        label: "Tell the owner",
        to: "owner",
        subject: "Billing email: {{payload.subject}}",
        body: "From {{payload.from}}\n\n{{payload.body}}",
        kind: "billing-alert",
      }),
      node("n_file", "log", 700, 790, {
        label: "File as other",
        message: "Filed as other: {{payload.subject}}",
      }),
      node("n_store", "email.store", 360, 960, {
        label: "Store the email",
      }),
    ],
    edges: [
      edge("n_trigger", "n_classify"),
      edge("n_classify", "n_is_support"),
      edge("n_is_support", "n_open", "yes"),
      edge("n_open", "n_store"),
      edge("n_is_support", "n_is_sales", "no"),
      edge("n_is_sales", "n_lead", "yes"),
      edge("n_lead", "n_store"),
      edge("n_is_sales", "n_is_billing", "no"),
      edge("n_is_billing", "n_notify", "yes"),
      edge("n_notify", "n_store"),
      edge("n_is_billing", "n_file", "no"),
      edge("n_file", "n_store"),
    ],
  };
}

export function weeklyReport(): Graph {
  return {
    nodes: [
      node("n_trigger", "trigger", 320, 0, {
        label: "Monday morning",
        triggerKind: "schedule",
        scheduleKind: "weekly",
        weekday: 1,
        hour: 8,
        minute: 0,
      }),
      node("n_report", "report.generate", 320, 160, {
        label: "Build the weekly summary",
        reportType: "weekly-operations",
      }),
      node("n_send", "email.send", 320, 320, {
        label: "Send the summary",
        to: "owner",
        subject: "Weekly operations summary",
        body: "{{steps.n_report.summary}}",
        kind: "report",
      }),
    ],
    edges: [
      edge("n_trigger", "n_report"),
      edge("n_report", "n_send"),
    ],
  };
}

export function quoteFollowUp(): Graph {
  return {
    nodes: [
      node("n_trigger", "trigger", 320, 0, {
        label: "Manual run",
        triggerKind: "manual",
      }),
      node("n_has_company", "condition", 320, 160, {
        label: "Company on the record?",
        left: "payload.company",
        op: "exists",
      }),
      node("n_task", "task.create", 40, 340, {
        label: "Chase the quote",
        title: "Send {{payload.company}} the revised quote",
        dueDays: 2,
        relatedType: "lead",
        relatedId: "{{payload.leadId}}",
      }),
      node("n_log", "log", 560, 340, {
        label: "Leave it for an operator",
        message: "No company on the record for {{payload.name}}. Left for an operator.",
      }),
    ],
    edges: [
      edge("n_trigger", "n_has_company"),
      edge("n_has_company", "n_task", "yes"),
      edge("n_has_company", "n_log", "no"),
    ],
  };
}

export function blankGraph(): Graph {
  return {
    nodes: [
      node("n_trigger", "trigger", 320, 40, {
        label: "Manual trigger",
        triggerKind: "manual",
      }),
    ],
    edges: [],
  };
}

const BUILDERS: Record<TemplateKey, () => Graph> = {
  "support-auto-reply": supportAutoReply,
  "lead-intake": leadIntake,
  "email-processing": emailProcessing,
  "weekly-report": weeklyReport,
  "quote-follow-up": quoteFollowUp,
};

const COPY: Record<TemplateKey, { name: string; description: string; publish: boolean }> = {
  "support-auto-reply": {
    name: "Support auto-reply",
    description: "When someone writes through the support form, match a help article. A strong match sends the reply and marks the conversation waiting. Otherwise it is assigned and the assignee is told.",
    publish: true,
  },
  "lead-intake": {
    name: "New lead intake",
    description: "When a lead form comes in, stop if the email is missing. Otherwise create or update the lead, score it, add a row to the lead register, tell the owner, and set a follow-up for the next day.",
    publish: true,
  },
  "email-processing": {
    name: "Email processing",
    description: "When an email arrives, decide whether it is support, sales, billing, or other. Open a conversation, update a lead, or tell the owner, then store the category and any details pulled from the message.",
    publish: true,
  },
  "weekly-report": {
    name: "Weekly operations report",
    description: "Monday at 08:00 in the workspace timezone, collect the last seven days and send the operations summary.",
    publish: true,
  },
  "quote-follow-up": {
    name: "Quote follow-up",
    description: "A draft for chasing a quote when a company is already on the record. It is not published, so nothing runs it until someone does.",
    publish: false,
  },
};

export function workflowTemplate(key: TemplateKey): WorkflowTemplate {
  return { key, ...COPY[key], graph: BUILDERS[key]() };
}

export function shippedTemplates(): WorkflowTemplate[] {
  return (Object.keys(BUILDERS) as TemplateKey[]).map((key) => workflowTemplate(key));
}

export function samplePayload(triggerKind: string, formKey?: string): Record<string, unknown> {
  if (triggerKind === "form" && formKey === "support") {
    return {
      name: "Claire Pemberton",
      email: "claire.pemberton@harrowmoss.example",
      message: "Can we book a site survey next Tuesday for the boardroom on the third floor?",
      source: "support-widget",
    };
  }
  if (triggerKind === "email") {
    return {
      from: "accounts@kestrelfreight.example",
      subject: "Invoice 4412 is overdue",
      body: "Please send a remittance copy for invoice 4412. Our accounts close on Friday.",
    };
  }
  if (triggerKind === "schedule") return { reason: "Run now" };
  if (triggerKind === "webhook") {
    return { event: "ping", email: "ops@northline.example", message: "Webhook check from the yard office." };
  }
  if (triggerKind === "manual") {
    return { name: "Imran Bashir", company: "Northline Logistics", leadId: "", message: "Chase the revised quote for the Korangi office." };
  }
  return {
    name: "Imran Bashir",
    email: "imran.bashir@northline.example",
    company: "Northline Logistics",
    phone: "+92 21 3588 0144",
    message: "We need a survey for the Korangi warehouse office, about 40 desks and a small mezzanine.",
    source: formKey === "contact" ? "contact" : "lead-form",
  };
}
