import { connectDB } from "@/lib/db";
import { can } from "@/lib/permissions";
import { integrationState } from "@/lib/server/integrations";
import { requireWorkspace } from "@/lib/server/session";
import { Connection } from "@/lib/server/models";
import { SheetForm } from "@/components/record-forms";
import { PageHead, Pill } from "@/components/ui";

export default async function ConnectionsPage() {
  const { user } = await requireWorkspace();
  await connectDB();
  const state = integrationState();
  const sheets = await Connection.findOne({ workspaceId: user.workspaceId, type: "sheets" }).lean();
  const config = (sheets?.config ?? {}) as { sheetId?: string; tabName?: string };
  const canWrite = can(user.role, "connection.write");

  return (
    <div>
      <PageHead title="Connections" text="A missing optional integration does not fail a run. The in-app table and the outbox are the record either way." />
      <div className="stack">
        <section className="panel pad">
          <h2>In-app tables</h2>
          <p><Pill value="ok" /> {state.tables.label}</p>
          <p className="muted">Every table row is written here. This does not depend on an environment variable.</p>
        </section>
        <section className="panel pad">
          <h2>Google Sheets</h2>
          <p><Pill value={state.sheets.configured ? "ok" : "draft"} /> {state.sheets.label}</p>
          <p className="muted">When GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_PRIVATE_KEY are set, new rows are also appended. If that call fails, the in-app row stays and the step still succeeds.</p>
          {canWrite ? <SheetForm sheetId={config.sheetId ?? ""} tabName={config.tabName ?? "Sheet1"} /> : <p className="small">Spreadsheet id: {config.sheetId || "not set"}. Operators and viewers cannot change this.</p>}
        </section>
        <section className="panel pad">
          <h2>Email sending</h2>
          <p><Pill value={state.email.configured ? "ok" : "draft"} /> {state.email.label}</p>
          <p className="muted">Resend is used when RESEND_API_KEY and EMAIL_FROM are set. Otherwise SMTP is used when SMTP_HOST, SMTP_USER, SMTP_PASS, and EMAIL_FROM are set. With neither, the message is marked delivered in the outbox.</p>
        </section>
      </div>
    </div>
  );
}
