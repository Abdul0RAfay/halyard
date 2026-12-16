import Link from "next/link";
import { CONVERSATION_STATUSES } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { requireWorkspace } from "@/lib/server/session";
import { Conversation } from "@/lib/server/models";
import { Empty, PageHead, Pill } from "@/components/ui";

export default async function SupportPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const current = CONVERSATION_STATUSES.includes(status as typeof CONVERSATION_STATUSES[number]) ? status! : "all";
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const rows = await Conversation.find({
    workspaceId: user.workspaceId,
    ...(current === "all" ? {} : { status: current }),
  }).sort({ updatedAt: -1 }).limit(100).lean();

  return (
    <div>
      <PageHead title="Support" text="Open, waiting, and resolved. A suggested reply comes from the matched help article.">
        <Link className="btn" href="/app/support/articles">Help articles</Link>
      </PageHead>
      <div className="filters">
        <Link href="/app/support" aria-current={current === "all" ? "page" : undefined}>All</Link>
        {CONVERSATION_STATUSES.map((item) => (
          <Link key={item} href={`/app/support?status=${item}`} aria-current={current === item ? "page" : undefined}>{item}</Link>
        ))}
      </div>
      {rows.length === 0 ? <Empty title="No conversations" text="The support form creates one when the auto-reply workflow runs." href={`/f/${workspace.slug}/support`} action="Open the support form" /> : (
        <table className="data">
          <thead><tr><th>From</th><th>Subject</th><th>Status</th><th>Intent</th><th>Updated</th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={String(row._id)}>
                <td><Link href={`/app/support/${String(row._id)}`}>{row.name}</Link><div className="small muted">{row.email}</div></td>
                <td>{row.subject}</td>
                <td><Pill value={row.status} /></td>
                <td className="small">{row.intent || "—"}</td>
                <td className="nums small">{formatWhen(row.updatedAt, workspace.timezone)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
