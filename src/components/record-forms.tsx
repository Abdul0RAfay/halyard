"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LEAD_STAGES } from "@/lib/constants";
import type { ActionResult } from "@/lib/server/action-result";
import {
  importTableCsv,
  markEmail,
  saveArticle,
  saveEmailRules,
  simulateEmail,
  toggleTask,
  updateConversation,
  updateLead,
} from "@/lib/server/actions/records";
import { generateWeeklyReport } from "@/lib/server/actions/records";
import { retryRunAction, runNow } from "@/lib/server/actions/workflows";
import { createWebhookKey, inviteMember, resetDemoData, saveSheetConnection, updateWorkspace } from "@/lib/server/actions/settings";

export function LeadEditor({
  id,
  stage,
  ownerId,
  people,
}: {
  id: string;
  stage: string;
  ownerId: string;
  people: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <form
      className="panel pad"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        start(async () => {
          const result = await updateLead(id, {
            stage: String(data.get("stage") ?? ""),
            ownerId: String(data.get("ownerId") ?? ""),
            note: String(data.get("note") ?? ""),
          });
          setError(result.ok ? "" : result.error);
          if (result.ok) router.refresh();
        });
      }}
    >
      <label className="field">
        <span>Stage</span>
        <select name="stage" defaultValue={stage}>{LEAD_STAGES.map((item) => <option key={item}>{item}</option>)}</select>
      </label>
      <label className="field">
        <span>Owner</span>
        <select name="ownerId" defaultValue={ownerId}>
          {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
      </label>
      <label className="field"><span>Note</span><textarea name="note" /></label>
      {error ? <p className="banner banner-bad">{error}</p> : null}
      <button className="btn-primary" disabled={pending} type="submit">Save</button>
    </form>
  );
}

export function ConversationEditor({
  id,
  status,
  assigneeId,
  tags,
  people,
}: {
  id: string;
  status: string;
  assigneeId: string;
  tags: string;
  people: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <form
      className="panel pad"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        start(async () => {
          const result = await updateConversation(id, {
            status: String(data.get("status") ?? ""),
            assigneeId: String(data.get("assigneeId") ?? ""),
            tags: String(data.get("tags") ?? ""),
            reply: String(data.get("reply") ?? ""),
          });
          setError(result.ok ? "" : result.error);
          if (result.ok) {
            const reply = event.currentTarget.elements.namedItem("reply");
            if (reply instanceof HTMLTextAreaElement) reply.value = "";
            router.refresh();
          }
        });
      }}
    >
      <label className="field">
        <span>Status</span>
        <select name="status" defaultValue={status}>
          <option>Open</option>
          <option>Waiting</option>
          <option>Resolved</option>
        </select>
      </label>
      <label className="field">
        <span>Assignee</span>
        <select name="assigneeId" defaultValue={assigneeId}>
          <option value="">Unassigned</option>
          {people.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
      </label>
      <label className="field"><span>Tags, comma separated</span><input name="tags" defaultValue={tags} /></label>
      <label className="field"><span>Reply</span><textarea name="reply" /></label>
      {error ? <p className="banner banner-bad">{error}</p> : null}
      <button className="btn-primary" disabled={pending} type="submit">Update</button>
    </form>
  );
}

export function ArticleForm({ id, title, keywords, body }: { id?: string; title?: string; keywords?: string; body?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <form
      className="panel pad"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        start(async () => {
          const result = await saveArticle(id ?? null, data);
          setError(result.ok ? "" : result.error);
          if (result.ok) router.refresh();
        });
      }}
    >
      <label className="field"><span>Title</span><input name="title" defaultValue={title} required /></label>
      <label className="field"><span>Keywords, comma separated</span><input name="keywords" defaultValue={keywords} required /></label>
      <label className="field"><span>Article</span><textarea name="body" defaultValue={body} required /></label>
      {error ? <p className="banner banner-bad">{error}</p> : null}
      <button className="btn-primary" disabled={pending} type="submit">Save article</button>
    </form>
  );
}

export function RulesForm({ rules }: { rules: Record<string, string> }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <form
      className="panel pad"
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        start(async () => {
          const result = await saveEmailRules(data);
          setMessage(result.ok ? result.message ?? "Saved." : result.error);
          if (result.ok) router.refresh();
        });
      }}
    >
      {["Support", "Sales", "Billing"].map((category) => (
        <label className="field" key={category}>
          <span>{category} keywords</span>
          <input name={category} defaultValue={rules[category] ?? ""} />
        </label>
      ))}
      <p className="small muted">Anything that matches none of these is filed as Other.</p>
      {message ? <p className="banner">{message}</p> : null}
      <button className="btn-primary" disabled={pending} type="submit">Save rules</button>
    </form>
  );
}

export function SimulateEmailForm() {
  const [submissionId] = useState(() => crypto.randomUUID());
  const [state, action, pending] = useActionState(simulateEmail, undefined as ActionResult<{ runId?: string }> | undefined);
  return (
    <form action={action} className="panel pad">
      <input type="hidden" name="submissionId" value={submissionId} />
      <label className="field"><span>From</span><input name="from" type="email" required placeholder="accounts@kestrelfreight.example" />{state?.ok === false && state.fieldErrors?.from ? <span className="err">{state.fieldErrors.from}</span> : null}</label>
      <label className="field"><span>Subject</span><input name="subject" required />{state?.ok === false && state.fieldErrors?.subject ? <span className="err">{state.fieldErrors.subject}</span> : null}</label>
      <label className="field"><span>Body</span><textarea name="body" required />{state?.ok === false && state.fieldErrors?.body ? <span className="err">{state.fieldErrors.body}</span> : null}</label>
      {state?.ok === false ? <p className="banner banner-bad">{state.error}</p> : null}
      {state?.ok === true ? <p className="banner banner-ok">{state.message}{state.data?.runId ? ` Run ${state.data.runId.slice(0, 8)}.` : ""}</p> : null}
      <button className="btn-primary" disabled={pending} type="submit">File this email</button>
    </form>
  );
}

export function ReviewedButton({ id, reviewed }: { id: string; reviewed: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button className="btn" type="button" disabled={pending} onClick={() => start(async () => { await markEmail(id, !reviewed); router.refresh(); })}>
      {reviewed ? "Mark unread" : "Mark reviewed"}
    </button>
  );
}

export function TaskCheck({ id, done }: { id: string; done: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <input
      type="checkbox"
      checked={done}
      disabled={pending}
      aria-label={done ? "Mark not done" : "Mark done"}
      onChange={(event) => start(async () => { await toggleTask(id, event.target.checked); router.refresh(); })}
    />
  );
}

export function CsvImport({ tableId }: { tableId: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <form
      className="panel pad"
      onSubmit={(event) => {
        event.preventDefault();
        const csv = String(new FormData(event.currentTarget).get("csv") ?? "");
        start(async () => {
          const result = await importTableCsv(tableId, csv);
          setMessage(result.ok ? result.message ?? "Imported." : result.error);
          if (result.ok) router.refresh();
        });
      }}
    >
      <label className="field"><span>CSV, with a header row</span><textarea name="csv" placeholder={"Name,Email\nAmina Shah,amina.shah@example.com"} /></label>
      {message ? <p className="banner">{message}</p> : null}
      <button className="btn" disabled={pending} type="submit">Add rows</button>
    </form>
  );
}

export function RunButtons({ workflowId, runId }: { workflowId?: string; runId?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div className="actions">
      {workflowId ? (
        <button
          className="btn"
          type="button"
          disabled={pending}
          onClick={() => start(async () => {
            const result = await runNow(workflowId);
            if (!result.ok || !result.data?.runId) {
              setError(result.ok ? "The run did not start." : result.error);
              return;
            }
            router.push(`/app/runs/${result.data.runId}`);
          })}
        >
          Run now
        </button>
      ) : null}
      {runId ? (
        <button
          className="btn-primary"
          type="button"
          disabled={pending}
          onClick={() => start(async () => {
            const result = await retryRunAction(runId);
            setError(result.ok ? "" : result.error);
            if (result.ok) router.refresh();
          })}
        >
          Retry from the failed step
        </button>
      ) : null}
      {error ? <span className="small" style={{ color: "var(--color-bad)" }}>{error}</span> : null}
    </div>
  );
}

export function GenerateReportButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <div>
      <button className="btn-primary" type="button" disabled={pending} onClick={() => start(async () => {
        const result = await generateWeeklyReport();
        setMessage(result.ok ? result.message ?? "Started." : result.error);
        if (result.ok && result.data?.runId) router.push(`/app/runs/${result.data.runId}`);
      })}>
        {pending ? "Running…" : "Generate now"}
      </button>
      {message ? <p className="small">{message}</p> : null}
    </div>
  );
}

export function WorkspaceForm({ name, timezone }: { name: string; timezone: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <form className="panel pad" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      start(async () => {
        const result = await updateWorkspace(data);
        setMessage(result.ok ? result.message ?? "Saved." : result.error);
        if (result.ok) router.refresh();
      });
    }}>
      <label className="field"><span>Workspace name</span><input name="name" defaultValue={name} required /></label>
      <label className="field"><span>Timezone</span><input name="timezone" defaultValue={timezone} required /></label>
      {message ? <p className="banner">{message}</p> : null}
      <button className="btn-primary" disabled={pending} type="submit">Save workspace</button>
    </form>
  );
}

export function InviteForm() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  const [password, setPassword] = useState("");
  return (
    <form className="panel pad" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      start(async () => {
        const result = await inviteMember(data);
        setPassword(result.ok ? result.data?.password ?? "" : "");
        setMessage(result.ok ? result.message ?? "Added." : result.error);
      });
    }}>
      <label className="field"><span>Name</span><input name="name" required /></label>
      <label className="field"><span>Email</span><input name="email" type="email" required /></label>
      <label className="field">
        <span>Role</span>
        <select name="role" defaultValue="operator">
          <option value="owner">Owner</option>
          <option value="operator">Operator</option>
          <option value="viewer">Viewer</option>
        </select>
      </label>
      {message ? <p className="banner">{message}</p> : null}
      {password ? <p className="banner banner-ok">Password: {password}</p> : null}
      <button className="btn" disabled={pending} type="submit">Add member</button>
    </form>
  );
}

export function WebhookForm() {
  const [pending, start] = useTransition();
  const [secret, setSecret] = useState("");
  const [message, setMessage] = useState("");
  return (
    <form className="panel pad" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      start(async () => {
        const result = await createWebhookKey(data);
        setSecret(result.ok ? result.data?.secret ?? "" : "");
        setMessage(result.ok ? result.message ?? "" : result.error);
      });
    }}>
      <label className="field"><span>Label</span><input name="label" placeholder="Yard office" required /></label>
      {message ? <p className="banner">{message}</p> : null}
      {secret ? <p className="banner banner-ok" style={{ wordBreak: "break-all" }}>{secret}</p> : null}
      <button className="btn" disabled={pending} type="submit">Create key</button>
    </form>
  );
}

export function SheetForm({ sheetId, tabName }: { sheetId: string; tabName: string }) {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <form className="panel pad" onSubmit={(event) => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      start(async () => {
        const result = await saveSheetConnection(data);
        setMessage(result.ok ? result.message ?? "Saved." : result.error);
      });
    }}>
      <label className="field"><span>Spreadsheet id</span><input name="sheetId" defaultValue={sheetId} /></label>
      <label className="field"><span>Tab name</span><input name="tabName" defaultValue={tabName} /></label>
      {message ? <p className="banner">{message}</p> : null}
      <button className="btn" disabled={pending} type="submit">Save sheet</button>
    </form>
  );
}

export function ResetDemoButton() {
  const [pending, start] = useTransition();
  const [message, setMessage] = useState("");
  return (
    <div className="panel pad">
      <p style={{ marginTop: 0 }}>Reload Marlow & Finch and Cedar Home Services from the sample set. Other workspaces are left alone.</p>
      <button className="btn-bad" type="button" disabled={pending} onClick={() => start(async () => {
        const result = await resetDemoData();
        setMessage(result.ok ? result.message ?? "Reloaded." : result.error);
      })}>{pending ? "Reloading…" : "Reset sample data"}</button>
      {message ? <p className="small">{message}</p> : null}
    </div>
  );
}
