import { triggerNode } from "@/lib/engine/graph";
import { scheduleFromNodeData, toCron } from "@/lib/engine/schedule";
import type { Graph } from "@/lib/engine/types";

export function triggerFields(graph: Graph): { triggerType: string; triggerKey: string } {
  const trigger = triggerNode(graph);
  const kind = String(trigger?.data.triggerKind ?? "manual");
  if (kind === "form") return { triggerType: "form", triggerKey: String(trigger?.data.formKey ?? "") };
  if (kind === "schedule") {
    const spec = scheduleFromNodeData(trigger?.data);
    return { triggerType: "schedule", triggerKey: spec ? toCron(spec) : "schedule" };
  }
  return { triggerType: kind || "manual", triggerKey: kind || "manual" };
}
