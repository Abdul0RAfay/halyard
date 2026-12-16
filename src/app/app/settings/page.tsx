import { connectDB } from "@/lib/db";
import { can } from "@/lib/permissions";
import { requireWorkspace } from "@/lib/server/session";
import { User, WebhookKey } from "@/lib/server/models";
import { InviteForm, ResetDemoButton, WebhookForm, WorkspaceForm } from "@/components/record-forms";
import { PageHead } from "@/components/ui";

export default async function SettingsPage() {
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const [members, keys] = await Promise.all([
    User.find({ workspaceId: user.workspaceId }).sort({ name: 1 }).lean(),
    WebhookKey.find({ workspaceId: user.workspaceId }).sort({ createdAt: -1 }).lean(),
  ]);
  const owner = can(user.role, "settings.write");

  return (
    <div>
      <PageHead title="Settings" text={`${user.name} is a ${user.role}. ${roleNote(user.role)}`} />
      <div className="split-even">
        <section>
          <h2>Workspace</h2>
          {owner ? <WorkspaceForm name={workspace.name} timezone={workspace.timezone} /> : (
            <div className="panel pad"><p>{workspace.name}</p><p className="muted">{workspace.timezone} · {workspace.plan}</p></div>
          )}
        </section>
        <section>
          <h2>Members</h2>
          <table className="data">
            <thead><tr><th>Name</th><th>Email</th><th>Role</th></tr></thead>
            <tbody>
              {members.map((member) => (
                <tr key={String(member._id)}><td>{member.name}</td><td>{member.email}</td><td>{member.role}</td></tr>
              ))}
            </tbody>
          </table>
          {owner ? <div style={{ marginTop: 12 }}><InviteForm /></div> : null}
        </section>
      </div>
      <section style={{ marginTop: 20 }}>
        <h2>Webhook keys</h2>
        <p className="muted small">Send the key as Authorization: Bearer on POST /api/hooks/&lt;workflow id&gt;. The same Idempotency-Key, or the same body, does not start a second run.</p>
        {keys.length === 0 ? <p className="muted">No keys yet.</p> : (
          <ul>{keys.map((key) => <li key={String(key._id)}>{key.label} · <span className="nums">{key.prefix}</span></li>)}</ul>
        )}
        {owner ? <WebhookForm /> : null}
      </section>
      {owner && (workspace.slug === "marlow-finch" || workspace.slug === "cedar-home") ? (
        <section style={{ marginTop: 20 }}>
          <h2>Sample data</h2>
          <ResetDemoButton />
        </section>
      ) : null}
    </div>
  );
}

function roleNote(role: string): string {
  if (role === "owner") return "Owners can publish workflows, change connections, and invite people.";
  if (role === "operator") return "Operators can run workflows and work the queues. They cannot publish, archive, or change connections.";
  return "Viewers can read runs, queues, and reports. They cannot edit or publish.";
}
