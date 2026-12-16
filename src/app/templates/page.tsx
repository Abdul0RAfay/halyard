import type { Metadata } from "next";
import { nodeSummary } from "@/lib/engine/catalog";
import { orderedNodeIds } from "@/lib/engine/graph";
import { shippedTemplates } from "@/lib/engine/templates";
import { SiteFrame } from "@/components/site-frame";

export const metadata: Metadata = { title: "Templates" };

export default function TemplatesPage() {
  const templates = shippedTemplates();
  return (
    <SiteFrame>
      <h1>Templates</h1>
      <p className="lede muted">Four of these are ready to publish. Quote follow-up stays a draft until someone decides to turn it on.</p>
      <div className="stack" style={{ marginTop: 20 }}>
        {templates.map((template) => {
          const order = orderedNodeIds(template.graph);
          const byId = new Map(template.graph.nodes.map((node) => [node.id, node]));
          return (
            <article key={template.key} className="panel pad">
              <h2>{template.name}</h2>
              <p className="muted">{template.description}</p>
              <p className="small faint">{template.publish ? "Published when a workspace is set up" : "Left as a draft"}</p>
              <ol>
                {order.map((id) => {
                  const node = byId.get(id);
                  if (!node) return null;
                  return <li key={id}>{node.data.label} <span className="muted">— {nodeSummary(node)}</span></li>;
                })}
              </ol>
            </article>
          );
        })}
      </div>
    </SiteFrame>
  );
}
