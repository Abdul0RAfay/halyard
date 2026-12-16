import { connectDB } from "@/lib/db";
import { excerpt, formatWhen } from "@/lib/format";
import { integrationState } from "@/lib/server/integrations";
import { requireWorkspace } from "@/lib/server/session";
import { Outbox } from "@/lib/server/models";
import { Empty, PageHead, Pill } from "@/components/ui";

export default async function OutboxPage() {
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const state = integrationState();
  const messages = await Outbox.find({ workspaceId: user.workspaceId }).sort({ createdAt: -1 }).limit(100).lean();

  return (
    <div>
      <PageHead title="Outbox" text={state.email.configured ? `Email provider: ${state.email.label}. A copy is kept here.` : "No email provider is configured. Messages are stored here and the run still succeeds."} />
      {messages.length === 0 ? <Empty title="Nothing sent" text="Workflows that send mail write a row here." /> : (
        <table className="data">
          <thead><tr><th>To</th><th>Subject</th><th>Status</th><th>When</th></tr></thead>
          <tbody>
            {messages.map((message) => (
              <tr key={String(message._id)}>
                <td>{message.to}<div className="small faint">{message.kind}</div></td>
                <td>{excerpt(message.subject, 80)}<div className="small muted">{excerpt(message.note || message.body, 90)}</div></td>
                <td><Pill value={message.status} /></td>
                <td className="nums small">{formatWhen(message.createdAt, workspace.timezone)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
