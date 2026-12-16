import { describe, expect, it } from "vitest";
import { classifyEmail, classifySupport } from "./classify";
import { StepError } from "./errors";
import { graphForExecution, resumeRun, retryRun, startRun, type StartRunOptions } from "./execute";
import { snapshotGraph } from "./graph";
import { createOnce } from "./idempotency";
import { MemoryRunStore, type RunStore } from "./store";
import { emailProcessing, leadIntake, quoteFollowUp, supportAutoReply, weeklyReport } from "./templates";
import type { ArticleMatch, Effects, EmailRule, Graph, RunRecord, WorkflowStatus } from "./types";

const articles: ArticleMatch[] = [
  {
    id: "a1",
    title: "Booking a site survey",
    body: "Surveys are booked two working days ahead. Send the site address and the name of who will be there.",
    keywords: ["site survey", "book a survey", "survey"],
  },
];

const rules: EmailRule[] = [
  { category: "Support", priority: "normal", keywords: ["site survey", "survey", "call-out", "retainer"] },
  { category: "Sales", priority: "normal", keywords: ["quote", "proposal", "fit-out", "pricing"] },
  { category: "Billing", priority: "high", keywords: ["invoice", "remittance", "overdue", "payment"] },
];

const leadPayload = {
  name: "Imran Bashir",
  email: "imran.bashir@northline.example",
  company: "Northline Logistics",
  phone: "+92 21 3588 0144",
  message: "We need a survey for the Korangi warehouse office, about 40 desks.",
  source: "lead-form",
};

type Harness = {
  effects: Effects;
  calls: Record<string, number>;
  subjects: string[];
  kinds: string[];
  control: { failEmailRemaining: number; permanentEmail: boolean };
};

function harness(store: RunStore, control = { failEmailRemaining: 0, permanentEmail: false }): Harness {
  const calls: Record<string, number> = {};
  const bump = (name: string) => {
    calls[name] = (calls[name] ?? 0) + 1;
  };
  const subjects: string[] = [];
  const kinds: string[] = [];
  const ledger = new Map<string, Record<string, unknown>>();

  const effects: Effects = {
    async classify(_ctx, input) {
      bump("classify");
      const text = String(input.text ?? "");
      const result = input.mode === "support" ? classifySupport(text, articles) : classifyEmail(text, rules);
      return { ...result };
    },
    async leadUpsert(ctx, input) {
      const stored = await store.get(ctx.runId);
      const validate = stored?.steps.find((step) => step.nodeId === "n_validate");
      if (validate) expect(validate.status).toBe("succeeded");
      return createOnce({
        find: async () => ledger.get(`${ctx.runId}:${ctx.nodeId}:lead`) ?? null,
        create: async () => {
          bump("lead");
          const result = {
            leadId: `lead-${calls.lead}`,
            created: true,
            score: 75,
            stage: "New",
            ownerName: "Sami Qureshi",
            email: input.email,
            note: "Lead saved",
          };
          ledger.set(`${ctx.runId}:${ctx.nodeId}:lead`, result);
          return result;
        },
        isDuplicate: () => false,
      });
    },
    async supportOpen(_ctx, input) {
      bump("open");
      return { conversationId: "conv-1", status: "Open", subject: input.subject || "Support request", note: "Conversation opened" };
    },
    async supportDraft(_ctx, input) {
      bump("draft");
      const title = String(input.articleTitle || "");
      const draft = title
        ? `Hello ${input.customerName},\n\nThis sounds like “${title}”.\n\nSurveys are booked two working days ahead.`
        : `Hello ${input.customerName},\n\nSomeone on the desk will pick this up.`;
      return { draft, articleId: input.articleId || null, note: title ? "Draft written from the article" : "No article to quote" };
    },
    async supportUpdate(_ctx, input) {
      bump("update");
      const assign = input.assign === true;
      return {
        conversationId: input.conversationId,
        status: input.status,
        assigneeName: assign ? "Sami Qureshi" : "",
        assigneeEmail: assign ? "operator@marlowfinch.demo" : "",
        note: assign ? "Assigned to Sami Qureshi" : `Status set to ${String(input.status)}`,
      };
    },
    async tableRow(ctx, input) {
      return createOnce({
        find: async () => ledger.get(`${ctx.runId}:${ctx.nodeId}:row`) ?? null,
        create: async () => {
          bump("row");
          const result = {
            tableId: "table-1",
            rowId: `row-${calls.row}`,
            mode: "in-app",
            note: "Row saved to the in-app table. Google Sheets is not configured.",
            cells: input.cells,
          };
          ledger.set(`${ctx.runId}:${ctx.nodeId}:row`, result);
          return result;
        },
        isDuplicate: () => false,
      });
    },
    async emailSend(ctx, input) {
      bump("email");
      subjects.push(String(input.subject ?? ""));
      kinds.push(String(input.kind ?? ""));
      if (control.permanentEmail) throw new StepError("The mail provider rejected the message", false);
      if (control.failEmailRemaining > 0) {
        control.failEmailRemaining -= 1;
        throw new StepError("The mail provider timed out before accepting the message", true);
      }
      return createOnce({
        find: async () => ledger.get(`${ctx.runId}:${ctx.nodeId}:email`) ?? null,
        create: async () => {
          bump("emailCommitted");
          const result = {
            outboxId: `out-${calls.emailCommitted}`,
            status: "delivered-in-app",
            provider: "outbox",
            to: input.to,
            subject: input.subject,
            note: "Stored in the Outbox. No email provider is configured.",
          };
          ledger.set(`${ctx.runId}:${ctx.nodeId}:email`, result);
          return result;
        },
        isDuplicate: () => false,
      });
    },
    async emailStore(ctx) {
      return createOnce({
        find: async () => ledger.get(`${ctx.runId}:${ctx.nodeId}:stored`) ?? null,
        create: async () => {
          bump("store");
          const result = { emailId: `mail-${calls.store}`, note: "Email stored" };
          ledger.set(`${ctx.runId}:${ctx.nodeId}:stored`, result);
          return result;
        },
        isDuplicate: () => false,
      });
    },
    async taskCreate(ctx, input) {
      return createOnce({
        find: async () => ledger.get(`${ctx.runId}:${ctx.nodeId}:task`) ?? null,
        create: async () => {
          bump("task");
          const result = { taskId: `task-${calls.task}`, title: input.title, note: "Task created" };
          ledger.set(`${ctx.runId}:${ctx.nodeId}:task`, result);
          return result;
        },
        isDuplicate: () => false,
      });
    },
    async reportGenerate() {
      bump("report");
      return {
        reportId: "report-1",
        title: "Week of 8 Dec 2026",
        summary: "4 new leads, 6 conversations, 11 emails, 18 runs succeeded.",
        note: "Report saved",
      };
    },
    async log(_ctx, input) {
      bump("log");
      return { activityId: "act-1", message: input.message, note: String(input.message) };
    },
  };

  return { effects, calls, subjects, kinds, control };
}

function workflow(status: WorkflowStatus = "live") {
  return { id: "wf-lead", workspaceId: "ws-marlow", name: "New lead intake", status };
}

function options(partial: Partial<StartRunOptions> & Pick<StartRunOptions, "store" | "effects"> & { graph: Graph }): StartRunOptions & { graph: Graph } {
  return {
    workflow: workflow(),
    version: { id: "ver-1", number: 1 },
    mode: "live",
    triggerType: "form",
    payload: leadPayload,
    idempotencyKey: "form:once",
    now: new Date("2026-12-16T08:00:00.000Z"),
    backoffMs: [0, 0],
    sleep: async () => {},
    ...partial,
  };
}

function statuses(run: RunRecord | null): Record<string, string> {
  const map: Record<string, string> = {};
  for (const step of run?.steps ?? []) map[step.nodeId] = step.status;
  return map;
}

function expectCovered(graph: Graph, run: RunRecord | null) {
  expect(run?.status).toBe("succeeded");
  const seen = new Set(run?.steps.map((step) => step.nodeId));
  for (const node of graph.nodes) expect(seen.has(node.id)).toBe(true);
  expect(run?.steps.every((step) => step.status === "succeeded" || step.status === "skipped")).toBe(true);
  expect(run?.steps.filter((step) => step.status === "skipped").every((step) => step.error == null)).toBe(true);
}

class FirstFindsMiss extends MemoryRunStore {
  finds = 0;
  override async findByKey(workflowId: string, idempotencyKey: string) {
    this.finds += 1;
    if (this.finds <= 2) return null;
    return super.findByKey(workflowId, idempotencyKey);
  }
}

describe("workflow execution", () => {
  it("runs lead intake end to end and persists each step before the next", async () => {
    const store = new MemoryRunStore();
    const kit = harness(store);
    const graph = leadIntake();
    const result = await startRun(options({ store, effects: kit.effects, graph }));
    expectCovered(graph, result.run);
    expect(kit.calls.lead).toBe(1);
    expect(kit.calls.row).toBe(1);
    expect(kit.calls.emailCommitted).toBe(1);
    expect(kit.calls.task).toBe(1);
    expect(result.run?.steps.find((step) => step.nodeId === "n_row")?.output).toMatchObject({ mode: "in-app" });
  });

  it("runs the other three templates from their triggers, one branch only", async () => {
    const support = supportAutoReply();
    const supportStore = new MemoryRunStore();
    const supportKit = harness(supportStore);
    const strong = await startRun(options({
      store: supportStore,
      effects: supportKit.effects,
      graph: support,
      workflow: { ...workflow(), id: "wf-support", name: "Support auto-reply" },
      triggerType: "form",
      payload: {
        name: "Claire Pemberton",
        email: "claire.pemberton@harrowmoss.example",
        message: "Can we book a site survey next Tuesday for the boardroom?",
      },
      idempotencyKey: "support:strong",
    }));
    expectCovered(support, strong.run);
    const strongStatus = statuses(strong.run);
    expect(strongStatus.n_send_reply).toBe("succeeded");
    expect(strongStatus.n_waiting).toBe("succeeded");
    expect(strongStatus.n_assign).toBe("skipped");
    expect(strongStatus.n_notify).toBe("skipped");
    expect(supportKit.kinds).toEqual(["support-reply"]);

    const weakStore = new MemoryRunStore();
    const weakKit = harness(weakStore);
    const weak = await startRun(options({
      store: weakStore,
      effects: weakKit.effects,
      graph: support,
      workflow: { ...workflow(), id: "wf-support", name: "Support auto-reply" },
      payload: { name: "Ruth Ellison", email: "ruth.ellison@client.example", message: "Hello, just checking in." },
      idempotencyKey: "support:weak",
    }));
    expectCovered(support, weak.run);
    const weakStatus = statuses(weak.run);
    expect(weakStatus.n_send_reply).toBe("skipped");
    expect(weakStatus.n_assign).toBe("succeeded");
    expect(weakStatus.n_notify).toBe("succeeded");
    expect(weakKit.kinds).toEqual(["support-escalation"]);
    expect(weak.run?.steps.find((step) => step.nodeId === "n_assign")?.output).toMatchObject({ assigneeName: "Sami Qureshi" });

    const emailGraph = emailProcessing();
    const cases = [
      {
        key: "billing",
        payload: { from: "accounts@kestrelfreight.example", subject: "Invoice 4412 is overdue", body: "Remittance for invoice 4412 has not arrived." },
        succeeded: ["n_notify", "n_store"],
        skipped: ["n_open", "n_lead", "n_file"],
      },
      {
        key: "sales",
        payload: { from: "omar.daud@kestrelfreight.example", subject: "Quote for a warehouse fit-out", body: "Please send a quote for the fit-out of the bonded warehouse office." },
        succeeded: ["n_lead", "n_store"],
        skipped: ["n_open", "n_is_billing", "n_notify", "n_file"],
      },
      {
        key: "support-mail",
        payload: { from: "nadia.farooq@plover.example", subject: "Site survey", body: "We need to book a site survey before Friday." },
        succeeded: ["n_open", "n_store"],
        skipped: ["n_is_sales", "n_lead", "n_is_billing", "n_notify", "n_file"],
      },
      {
        key: "other",
        payload: { from: "news@example.com", subject: "Friday lunch menu", body: "The canteen menu is attached." },
        succeeded: ["n_file", "n_store"],
        skipped: ["n_open", "n_lead", "n_notify"],
      },
    ];

    for (const item of cases) {
      const store = new MemoryRunStore();
      const kit = harness(store);
      const result = await startRun(options({
        store,
        effects: kit.effects,
        graph: emailGraph,
        workflow: { ...workflow(), id: "wf-email", name: "Email processing" },
        triggerType: "email",
        payload: item.payload,
        idempotencyKey: item.key,
      }));
      expectCovered(emailGraph, result.run);
      const map = statuses(result.run);
      for (const id of item.succeeded) expect(map[id], `${item.key}:${id}`).toBe("succeeded");
      for (const id of item.skipped) expect(map[id], `${item.key}:${id}`).toBe("skipped");
      const sideEffects = ["n_open", "n_lead", "n_notify", "n_file"].filter((id) => map[id] === "succeeded");
      expect(sideEffects).toHaveLength(1);
    }

    const reportStore = new MemoryRunStore();
    const reportKit = harness(reportStore);
    const report = await startRun(options({
      store: reportStore,
      effects: reportKit.effects,
      graph: weeklyReport(),
      workflow: { ...workflow(), id: "wf-report", name: "Weekly operations report" },
      triggerType: "schedule",
      payload: {},
      idempotencyKey: "cron:weekly:2026-12-14T08:00",
    }));
    expectCovered(weeklyReport(), report.run);
    expect(reportKit.calls.report).toBe(1);
    expect(reportKit.kinds).toEqual(["report"]);
  });

  it("does not create a second run or a second lead for the same event", async () => {
    const store = new MemoryRunStore();
    const kit = harness(store);
    const graph = leadIntake();
    const first = await startRun(options({ store, effects: kit.effects, graph }));
    const second = await startRun(options({ store, effects: kit.effects, graph }));
    expect(second.created).toBe(false);
    expect(second.run?.id).toBe(first.run?.id);
    expect(store.all()).toHaveLength(1);
    expect(kit.calls.lead).toBe(1);
    expect(kit.calls.emailCommitted).toBe(1);
  });

  it("collapses a duplicate insert when both requests pass the first lookup", async () => {
    const store = new FirstFindsMiss();
    const kit = harness(store);
    const graph = leadIntake();
    const first = await startRun(options({ store, effects: kit.effects, graph, idempotencyKey: "race" }));
    const second = await startRun(options({ store, effects: kit.effects, graph, idempotencyKey: "race" }));
    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.run?.id).toBe(first.run?.id);
    expect(store.all()).toHaveLength(1);
    expect(kit.calls.lead).toBe(1);
  });

  it("retries a failed step without repeating earlier side effects", async () => {
    const store = new MemoryRunStore();
    const kit = harness(store, { failEmailRemaining: 0, permanentEmail: true });
    const graph = leadIntake();
    const failed = await startRun(options({ store, effects: kit.effects, graph, idempotencyKey: "lead:fail" }));
    expect(failed.run?.status).toBe("failed");
    expect(failed.run?.failedNodeId).toBe("n_notify");
    expect(failed.run?.error).toContain("Tell the owner");
    expect(failed.run?.error).toContain("rejected the message");
    expect(kit.calls.lead).toBe(1);
    expect(kit.calls.row).toBe(1);
    expect(kit.calls.task ?? 0).toBe(0);
    expect(kit.calls.emailCommitted ?? 0).toBe(0);

    const replay = await startRun(options({ store, effects: kit.effects, graph, idempotencyKey: "lead:fail" }));
    expect(replay.created).toBe(false);
    expect(replay.run?.status).toBe("failed");
    expect(kit.calls.lead).toBe(1);

    kit.control.permanentEmail = false;
    const retried = await retryRun({
      ...options({ store, effects: kit.effects, graph, idempotencyKey: "lead:fail" }),
      runId: failed.run!.id,
    });
    expect(retried.status).toBe("succeeded");
    expect(kit.calls.lead).toBe(1);
    expect(kit.calls.row).toBe(1);
    expect(kit.calls.emailCommitted).toBe(1);
    expect(kit.calls.task).toBe(1);
    expect(retried.steps.find((step) => step.nodeId === "n_notify")?.status).toBe("succeeded");
  });

  it("retries a transient mail failure inside the same run, then stops a permanent one", async () => {
    const store = new MemoryRunStore();
    const kit = harness(store, { failEmailRemaining: 2, permanentEmail: false });
    const graph = leadIntake();
    const result = await startRun(options({ store, effects: kit.effects, graph, idempotencyKey: "lead:transient" }));
    expect(result.run?.status).toBe("succeeded");
    expect(kit.calls.email).toBe(3);
    expect(kit.calls.emailCommitted).toBe(1);
    expect(result.run?.steps.find((step) => step.nodeId === "n_notify")?.attempt).toBe(3);

    const dead = new MemoryRunStore();
    const deadKit = harness(dead, { failEmailRemaining: 5, permanentEmail: false });
    const exhausted = await startRun(options({
      store: dead,
      effects: deadKit.effects,
      graph,
      idempotencyKey: "lead:exhausted",
      maxAttempts: 3,
    }));
    expect(exhausted.run?.status).toBe("failed");
    expect(deadKit.calls.email).toBe(3);
    expect(deadKit.calls.emailCommitted ?? 0).toBe(0);
    expect(deadKit.calls.lead).toBe(1);
  });

  it("fails a missing email on the check step and does not create a lead", async () => {
    const store = new MemoryRunStore();
    const kit = harness(store);
    const result = await startRun(options({
      store,
      effects: kit.effects,
      graph: leadIntake(),
      payload: { name: "No Email", email: "", company: "Paperkite Studio", message: "Call me." },
      idempotencyKey: "lead:missing",
    }));
    expect(result.run?.status).toBe("failed");
    expect(result.run?.failedNodeId).toBe("n_validate");
    expect(result.run?.error).toContain("Missing email address");
    expect(kit.calls.lead ?? 0).toBe(0);
    expect(kit.calls.row ?? 0).toBe(0);
  });

  it("records a skip for a paused workflow and still allows a test of the draft", async () => {
    const store = new MemoryRunStore();
    const kit = harness(store);
    const graph = leadIntake();
    const skipped = await startRun(options({
      store,
      effects: kit.effects,
      graph,
      workflow: workflow("paused"),
      idempotencyKey: "lead:paused",
    }));
    expect(skipped.run?.status).toBe("skipped");
    expect(skipped.run?.skipReason).toBe("Workflow is paused");
    expect(skipped.run?.steps).toHaveLength(0);
    expect(kit.calls.lead ?? 0).toBe(0);
    const again = await startRun(options({
      store,
      effects: kit.effects,
      graph,
      workflow: workflow("paused"),
      idempotencyKey: "lead:paused",
    }));
    expect(again.created).toBe(false);
    expect(store.all()).toHaveLength(1);

    const tested = await startRun(options({
      store,
      effects: kit.effects,
      graph,
      workflow: workflow("paused"),
      mode: "test",
      idempotencyKey: "lead:test-while-paused",
    }));
    expect(tested.run?.status).toBe("succeeded");
    expect(tested.run?.isTest).toBe(true);
    expect(kit.calls.lead).toBe(1);
  });

  it("keeps a published snapshot stable when the draft is edited", async () => {
    const published = leadIntake();
    const draft = snapshotGraph(published);
    const publishedSubject = String(published.nodes.find((node) => node.id === "n_notify")?.data.subject);
    draft.nodes.find((node) => node.id === "n_notify")!.data.subject = "DRAFT SUBJECT";
    published.nodes.find((node) => node.id === "n_notify")!.data.subject = "SHOULD NOT STICK";
    published.nodes.find((node) => node.id === "n_notify")!.data.subject = publishedSubject;

    const snapshot = snapshotGraph(published);
    draft.nodes.find((node) => node.id === "n_notify")!.data.subject = "DRAFT SUBJECT";
    expect(snapshot.nodes.find((node) => node.id === "n_notify")?.data.subject).toBe(publishedSubject);

    const liveGraph = graphForExecution({ status: "live", draftGraph: draft, publishedGraph: snapshot }, "live");
    const testGraph = graphForExecution({ status: "live", draftGraph: draft, publishedGraph: snapshot }, "test");
    expect(liveGraph?.nodes.find((node) => node.id === "n_notify")?.data.subject).toBe(publishedSubject);
    expect(testGraph?.nodes.find((node) => node.id === "n_notify")?.data.subject).toBe("DRAFT SUBJECT");

    const store = new MemoryRunStore();
    const kit = harness(store);
    if (!liveGraph || !testGraph) throw new Error("Expected both graphs");
    await startRun(options({ store, effects: kit.effects, graph: liveGraph, idempotencyKey: "live-graph" }));
    await startRun(options({
      store,
      effects: kit.effects,
      graph: testGraph,
      mode: "test",
      idempotencyKey: "draft-graph",
    }));
    expect(kit.subjects).toContain("New lead: Imran Bashir");
    expect(kit.subjects).toContain("DRAFT SUBJECT");
  });

  it("ignores live triggers for drafts and archived workflows", async () => {
    const store = new MemoryRunStore();
    const kit = harness(store);
    const graph = leadIntake();
    const draft = await startRun(options({ store, effects: kit.effects, graph, workflow: workflow("draft"), idempotencyKey: "draft" }));
    const archived = await startRun(options({ store, effects: kit.effects, graph, workflow: workflow("archived"), idempotencyKey: "archived" }));
    expect(draft.ignored).toBe(true);
    expect(archived.ignored).toBe(true);
    expect(store.all()).toHaveLength(0);
    expect(kit.calls.lead ?? 0).toBe(0);
  });

  it("waits without blocking and continues once, then does not repeat the rest", async () => {
    const graph: Graph = {
      nodes: [
        { id: "n_trigger", type: "trigger", position: { x: 0, y: 0 }, data: { label: "Manual", triggerKind: "manual" } },
        { id: "n_wait", type: "wait", position: { x: 0, y: 80 }, data: { label: "Wait an hour", amount: 1, unit: "hours" } },
        { id: "n_log", type: "log", position: { x: 0, y: 160 }, data: { label: "After the wait", message: "Continued" } },
      ],
      edges: [
        { id: "a", source: "n_trigger", target: "n_wait" },
        { id: "b", source: "n_wait", target: "n_log" },
      ],
    };
    const store = new MemoryRunStore();
    const kit = harness(store);
    const start = new Date("2026-12-16T08:00:00.000Z");
    const paused = await startRun(options({
      store,
      effects: kit.effects,
      graph,
      triggerType: "manual",
      payload: { name: "Helen" },
      idempotencyKey: "wait:1",
      now: start,
    }));
    expect(paused.run?.status).toBe("waiting");
    expect(kit.calls.log ?? 0).toBe(0);

    const early = await resumeRun({
      ...options({ store, effects: kit.effects, graph, now: new Date("2026-12-16T08:30:00.000Z") }),
      runId: paused.run!.id,
    });
    expect(early.status).toBe("waiting");
    expect(kit.calls.log ?? 0).toBe(0);

    const done = await resumeRun({
      ...options({ store, effects: kit.effects, graph, now: new Date("2026-12-16T10:00:00.000Z") }),
      runId: paused.run!.id,
    });
    expect(done.status).toBe("succeeded");
    expect(kit.calls.log).toBe(1);

    const repeat = await resumeRun({
      ...options({ store, effects: kit.effects, graph, now: new Date("2026-12-16T12:00:00.000Z") }),
      runId: paused.run!.id,
    });
    expect(repeat.status).toBe("succeeded");
    expect(kit.calls.log).toBe(1);
  });

  it("takes one path on the quote draft", async () => {
    const graph = quoteFollowUp();
    const store = new MemoryRunStore();
    const kit = harness(store);
    const withCompany = await startRun(options({
      store,
      effects: kit.effects,
      graph,
      workflow: workflow("draft"),
      mode: "test",
      triggerType: "manual",
      payload: { name: "Imran Bashir", company: "Northline Logistics" },
      idempotencyKey: "quote:yes",
    }));
    expect(statuses(withCompany.run).n_task).toBe("succeeded");
    expect(statuses(withCompany.run).n_log).toBe("skipped");

    const without = await startRun(options({
      store,
      effects: kit.effects,
      graph,
      workflow: workflow("draft"),
      mode: "test",
      triggerType: "manual",
      payload: { name: "Walk-in", company: "" },
      idempotencyKey: "quote:no",
    }));
    expect(statuses(without.run).n_task).toBe("skipped");
    expect(statuses(without.run).n_log).toBe("succeeded");
  });
});
