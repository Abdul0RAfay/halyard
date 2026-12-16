import type { Graph, WfEdge, WfNode } from "./types";

export function triggerNode(graph: Graph): WfNode | null {
  return graph.nodes.find((node) => node.type === "trigger") ?? null;
}

export function adjacency(graph: Graph): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const edge of graph.edges) {
    const list = map.get(edge.source) ?? [];
    list.push(edge.target);
    map.set(edge.source, list);
  }
  return map;
}

export function reachableFrom(graph: Graph, startIds: string[]): Set<string> {
  const next = adjacency(graph);
  const seen = new Set<string>();
  const queue = [...startIds];
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    for (const target of next.get(id) ?? []) {
      if (!seen.has(target)) queue.push(target);
    }
  }
  return seen;
}

/** Nodes that can only be reached through the untaken branch, excluding joins. */
export function exclusiveDownstream(graph: Graph, takenTargets: string[], untakenTargets: string[]): string[] {
  const taken = reachableFrom(graph, takenTargets);
  const untaken = reachableFrom(graph, untakenTargets);
  const skip: string[] = [];
  for (const id of untaken) {
    if (!taken.has(id)) skip.push(id);
  }
  return skip;
}

export function findCycle(graph: Graph): string[] | null {
  const next = adjacency(graph);
  const color = new Map<string, number>();
  const stack: string[] = [];

  const visit = (id: string): string[] | null => {
    color.set(id, 1);
    stack.push(id);
    for (const target of next.get(id) ?? []) {
      const state = color.get(target) ?? 0;
      if (state === 0) {
        const found = visit(target);
        if (found) return found;
      } else if (state === 1) {
        const start = stack.indexOf(target);
        return start === -1 ? [target] : stack.slice(start);
      }
    }
    stack.pop();
    color.set(id, 2);
    return null;
  };

  for (const node of graph.nodes) {
    if ((color.get(node.id) ?? 0) === 0) {
      const found = visit(node.id);
      if (found) return found;
    }
  }
  return null;
}

export function orderedNodeIds(graph: Graph): string[] {
  const trigger = triggerNode(graph);
  if (!trigger) return graph.nodes.map((node) => node.id);
  const next = adjacency(graph);
  const ordered: string[] = [];
  const seen = new Set<string>();
  const queue = [trigger.id];
  while (queue.length > 0) {
    const id = queue.shift();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    ordered.push(id);
    for (const target of next.get(id) ?? []) {
      if (!seen.has(target)) queue.push(target);
    }
  }
  for (const node of graph.nodes) {
    if (!seen.has(node.id)) ordered.push(node.id);
  }
  return ordered;
}

export function edgesFrom(graph: Graph, nodeId: string, handle?: string): WfEdge[] {
  return graph.edges.filter((edge) => {
    if (edge.source !== nodeId) return false;
    if (!handle) return true;
    return (edge.sourceHandle ?? "out") === handle;
  });
}

export function snapshotGraph(graph: Graph): Graph {
  return structuredClone(graph);
}
