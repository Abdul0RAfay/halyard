import { connectDB } from "@/lib/db";
import { can } from "@/lib/permissions";
import { deleteArticle } from "@/lib/server/actions/records";
import { requireWorkspace } from "@/lib/server/session";
import { Article } from "@/lib/server/models";
import { ArticleForm } from "@/components/record-forms";
import { Empty, PageHead } from "@/components/ui";

export default async function ArticlesPage() {
  const { user } = await requireWorkspace();
  await connectDB();
  const articles = await Article.find({ workspaceId: user.workspaceId }).sort({ title: 1 }).lean();
  const canWrite = can(user.role, "queue.write");

  return (
    <div>
      <PageHead title="Help articles" text="The support workflow matches keywords in these articles. Confidence is the share of keywords that appear in the message." />
      {articles.length === 0 ? <Empty title="No articles" text="Add one so the auto-reply has something to match." /> : (
        <div className="stack">
          {articles.map((article) => (
            <article key={String(article._id)} className="panel pad">
              <h2>{article.title}</h2>
              <p className="small faint">{article.keywords.join(", ")}</p>
              <p style={{ whiteSpace: "pre-wrap" }}>{article.body}</p>
              {canWrite ? (
                <form action={deleteArticle.bind(null, String(article._id))}>
                  <button className="btn-quiet" type="submit">Remove</button>
                </form>
              ) : null}
            </article>
          ))}
        </div>
      )}
      {canWrite ? <div style={{ marginTop: 16 }}><h2>New article</h2><ArticleForm /></div> : null}
    </div>
  );
}
