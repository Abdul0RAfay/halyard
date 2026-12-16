import Link from "next/link";
import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireWorkspace } from "@/lib/server/session";
import { EmailMessage } from "@/lib/server/models";
import { ReviewedButton } from "@/components/record-forms";
import { PageHead, Pill } from "@/components/ui";

export default async function EmailDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const email = await EmailMessage.findOne({ _id: id, workspaceId: user.workspaceId }).lean();
  if (!email) notFound();
  const extracted = (email.extracted ?? {}) as { phones?: string[]; references?: string[] };

  return (
    <div>
      <PageHead title={email.subject} text={email.from}>
        <Pill value={email.category} />
        <Pill value={email.priority} />
      </PageHead>
      <p className="small muted">{formatWhen(email.createdAt, workspace.timezone)}{email.reviewed ? " · reviewed" : " · unread"}</p>
      <div className="panel pad"><p style={{ whiteSpace: "pre-wrap", margin: 0 }}>{email.body}</p></div>
      <p className="small">Phones: {extracted.phones?.join(", ") || "none"} · References: {extracted.references?.join(", ") || "none"}</p>
      {email.linkedType && email.linkedId ? <p><Link href={email.linkedType === "lead" ? `/app/leads/${email.linkedId}` : `/app/support/${email.linkedId}`}>Linked {email.linkedType}</Link></p> : <p className="small muted">No linked record.</p>}
      {email.runId ? <p><Link href={`/app/runs/${email.runId}`}>Opened by a run</Link></p> : null}
      {can(user.role, "queue.write") ? <ReviewedButton id={String(email._id)} reviewed={Boolean(email.reviewed)} /> : null}
    </div>
  );
}
