import { notFound } from "next/navigation";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requireWorkspace } from "@/lib/server/session";
import { Article, Conversation, Message, User } from "@/lib/server/models";
import { ConversationEditor } from "@/components/record-forms";
import { PageHead, Pill } from "@/components/ui";

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!mongoose.isValidObjectId(id)) notFound();
  const { user, workspace } = await requireWorkspace();
  await connectDB();
  const conversation = await Conversation.findOne({ _id: id, workspaceId: user.workspaceId }).lean();
  if (!conversation) notFound();
  const [messages, people, article] = await Promise.all([
    Message.find({ conversationId: conversation._id, workspaceId: user.workspaceId }).sort({ createdAt: 1 }).lean(),
    User.find({ workspaceId: user.workspaceId }).select("name").lean(),
    conversation.intent ? Article.findOne({ workspaceId: user.workspaceId, title: conversation.intent }).lean() : null,
  ]);
  const names = new Map(people.map((person) => [String(person._id), person.name]));

  return (
    <div className="split">
      <div>
        <PageHead title={conversation.subject} text={`${conversation.name} · ${conversation.email}`}>
          <Pill value={conversation.status} />
        </PageHead>
        <p className="small muted">Assignee: {conversation.assigneeId ? names.get(String(conversation.assigneeId)) ?? "Unknown" : "Unassigned"}{conversation.tags?.length ? ` · ${conversation.tags.join(", ")}` : ""}</p>
        <div className="thread">
          {messages.map((message) => (
            <article key={String(message._id)} className={`bubble ${message.author}`}>
              <div className="small faint">{message.authorName} · {formatWhen(message.createdAt, workspace.timezone)}</div>
              <p style={{ whiteSpace: "pre-wrap", marginBottom: 0 }}>{message.body}</p>
            </article>
          ))}
        </div>
      </div>
      <div className="stack">
        {article ? (
          <div className="panel pad">
            <h2>Suggested reply</h2>
            <p className="small faint">{article.title}</p>
            <p style={{ whiteSpace: "pre-wrap" }}>{article.body}</p>
          </div>
        ) : <div className="panel pad"><h2>Suggested reply</h2><p className="muted">No help article matches this subject closely enough to suggest one.</p></div>}
        {can(user.role, "queue.write") ? (
          <ConversationEditor
            id={String(conversation._id)}
            status={conversation.status}
            assigneeId={conversation.assigneeId ? String(conversation.assigneeId) : ""}
            tags={(conversation.tags ?? []).join(", ")}
            people={people.map((person) => ({ id: String(person._id), name: person.name }))}
          />
        ) : <p className="muted small">Viewers can read this thread. Replies are limited to operators and owners.</p>}
      </div>
    </div>
  );
}
