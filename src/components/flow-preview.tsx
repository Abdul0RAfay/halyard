import { nodeSummary } from "@/lib/engine/catalog";
import { supportAutoReply } from "@/lib/engine/templates";

export function FlowPreview() {
  const graph = supportAutoReply();
  const placed = graph.nodes.map((node) => ({
    node,
    x: 16 + node.position.x * 0.92,
    y: 16 + node.position.y * 0.3,
  }));
  const at = new Map(placed.map((item) => [item.node.id, item]));
  return (
    <div className="preview" aria-hidden="true">
      <svg width="100%" height="100%" style={{ position: "absolute", inset: 0 }}>
        {graph.edges.map((edge) => {
          const from = at.get(edge.source);
          const to = at.get(edge.target);
          if (!from || !to) return null;
          return <line key={edge.id} x1={from.x + 105} y1={from.y + 52} x2={to.x + 105} y2={to.y} stroke="#c8c2b8" strokeWidth="1" />;
        })}
      </svg>
      {placed.map(({ node, x, y }) => (
        <div key={node.id} className="step-node" style={{ left: x, top: y }}>
          <div className="type">{node.type === "trigger" ? "Trigger" : node.type === "condition" ? "Condition" : "Step"}</div>
          <strong>{node.data.label}</strong>
          <div className="summary">{nodeSummary(node)}</div>
        </div>
      ))}
    </div>
  );
}
