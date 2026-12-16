import Link from "next/link";
import { EMAIL_CATEGORIES } from "@/lib/constants";
import { connectDB } from "@/lib/db";
import { excerpt, formatWhen } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireWorkspace } from "@/lib/server/session";
import { EmailMessage } from "@/lib/server/models";
import { SimulateEmailForm } from "@/components/record-forms";
import { Empty, PageHead, Pill } from "@/components/ui";

export default async function EmailPage({ searchParams }: { searchParams: Promise<{ category?: string }> }) {
  const { category } = await searchParams;
  const current = EMAIL_CATEGORIES.includes(category as typeof EMAIL_CATEGORIES[number]) ? category! : "all";
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const rows = await EmailMessage.find({
    workspaceId: user.workspaceId,
    ...(current === "all" ? {} : { category: current }),
  }).sort({ createdAt: -1 }).limit(100).lean();

  return (
    <div>
      <PageHead title="Email" text="Processed mail. Nothing here was fetched from a real inbox. Use the form to file one.">
        <Link className="btn" href="/app/email/rules">Rules</Link>
      </PageHead>
      <div className="filters">
        <Link href="/app/email" aria-current={current === "all" ? "page" : undefined}>All</Link>
        {EMAIL_CATEGORIES.map((item) => (
          <Link key={item} href={`/app/email?category=${item}`} aria-current={current === item ? "page" : undefined}>{item}</Link>
        ))}
      </div>
      {rows.length === 0 ? <Empty title="No processed email" text="File a message below, or run the email workflow." /> : (
        <table className="data">
          <thead><tr><th>From</th><th>Subject</th><th>Category</th><th>Priority</th><th>When</th></tr></thead>
          <tbody>
            {rows.map((row) => (
              <tr key={String(row._id)}>
                <td><Link href={`/app/email/${String(row._id)}`}>{row.from}</Link>{row.reviewed ? null : <div className="small faint">Unread</div>}</td>
                <td>{excerpt(row.subject, 80)}</td>
                <td><Pill value={row.category} /></td>
                <td><Pill value={row.priority} /></td>
                <td className="nums small">{formatWhen(row.createdAt, workspace.timezone)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {can(user.role, "queue.write") ? (
        <div style={{ marginTop: 16 }}>
          <h2>File an incoming email</h2>
          <SimulateEmailForm />
        </div>
      ) : null}
    </div>
  );
}
