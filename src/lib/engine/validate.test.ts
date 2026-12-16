import { describe, expect, it } from "vitest";
import { blankGraph, emailProcessing, leadIntake, quoteFollowUp, supportAutoReply, weeklyReport } from "./templates";
import type { Graph, WfNode } from "./types";
import { validateGraph } from "./validate";

function linear(): Graph {
  return structuredClone(leadIntake());
}

describe("validateGraph", () => {
  it("accepts the shipped templates and a blank manual workflow", () => {
    for (const graph of [supportAutoReply(), leadIntake(), emailProcessing(), weeklyReport(), quoteFollowUp(), blankGraph()]) {
      expect(validateGraph(graph)).toEqual([]);
    }
  });

  it("blocks a workflow with no trigger", () => {
    const graph = linear();
    graph.nodes = graph.nodes.filter((node) => node.type !== "trigger");
    graph.edges = graph.edges.filter((edge) => edge.source !== "n_trigger");
    const issues = validateGraph(graph);
    expect(issues.some((issue) => issue.code === "trigger" && issue.message.includes("exactly one"))).toBe(true);
  });

  it("blocks a second trigger and marks that node", () => {
    const graph = linear();
    graph.nodes.push({
      id: "n_extra",
      type: "trigger",
      position: { x: 0, y: 0 },
      data: { label: "Extra", triggerKind: "manual" },
    });
    const issues = validateGraph(graph);
    expect(issues.some((issue) => issue.nodeId === "n_extra" && issue.code === "trigger")).toBe(true);
  });

  it("marks a disconnected step", () => {
    const graph = linear();
    graph.nodes.push({
      id: "n_loose",
      type: "log",
      position: { x: 0, y: 0 },
      data: { label: "Loose note", message: "Nobody reaches this." },
    });
    const issues = validateGraph(graph);
    expect(issues.find((issue) => issue.nodeId === "n_loose")?.code).toBe("unreachable");
  });

  it("marks every step in a cycle", () => {
    const graph = linear();
    graph.edges.push({ id: "back", source: "n_task", target: "n_lead", sourceHandle: null });
    const issues = validateGraph(graph);
    const cycleIds = issues.filter((issue) => issue.code === "cycle").map((issue) => issue.nodeId);
    expect(cycleIds).toContain("n_lead");
    expect(cycleIds).toContain("n_task");
  });

  it("marks an empty required field on the node", () => {
    const graph = linear();
    const notify = graph.nodes.find((node) => node.id === "n_notify") as WfNode;
    notify.data.subject = "  ";
    const issues = validateGraph(graph);
    const problem = issues.find((issue) => issue.nodeId === "n_notify");
    expect(problem?.field).toBe("subject");
    expect(problem?.message).toMatch(/Subject is required/);
  });

  it("requires both Yes and No on a condition", () => {
    const graph = structuredClone(supportAutoReply());
    graph.edges = graph.edges.filter((edge) => edge.id !== "n_confidence-no-n_assign");
    const issues = validateGraph(graph);
    expect(issues.find((issue) => issue.nodeId === "n_confidence")?.code).toBe("branch");
  });
});
