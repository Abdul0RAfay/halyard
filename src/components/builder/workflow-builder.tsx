"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Background,
  Controls,
  Handle,
  Position,
  ReactFlow,
  addEdge,
  useEdgesState,
  useNodesState,
  type Connection,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { COMPARE_OPTIONS, PALETTE, defaultNodeData, nodeSummary } from "@/lib/engine/catalog";
import { orderedNodeIds } from "@/lib/engine/graph";
import { samplePayload } from "@/lib/engine/templates";
import { issuesByNode, validateGraph } from "@/lib/engine/validate";
import type { Graph, GraphIssue, NodeType, WfNode } from "@/lib/engine/types";
import { publishWorkflow, restoreVersion, saveDraft, setWorkflowStatus, testDraft } from "@/lib/server/actions/workflows";

type StepData = {
  stepType: NodeType;
  fields: Record<string, unknown> & { label: string };
  issue?: string;
};

type VersionRow = { id: string; version: number; publishedAt: string };

const nodeTypes = { step: StepNode };

export function WorkflowBuilder({
  workflowId,
  name,
  status,
  timeZone,
  canWrite,
  canRun,
  canArchive,
  initial,
  versions,
}: {
  workflowId: string;
  name: string;
  status: string;
  timeZone: string;
  canWrite: boolean;
  canRun: boolean;
  canArchive: boolean;
  initial: Graph;
  versions: VersionRow[];
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [title, setTitle] = useState(name);
  const [nodes, setNodes, onNodesChange] = useNodesState<Node<StepData>>(toNodes(initial, {}));
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(toEdges(initial));
  const [selected, setSelected] = useState<string | null>(initial.nodes[0]?.id ?? null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [payloadText, setPayloadText] = useState(() => JSON.stringify(initialPayload(initial), null, 2));

  const graph = useMemo(() => toGraph(nodes, edges), [nodes, edges]);
  const selectedNode = nodes.find((node) => node.id === selected) ?? null;
  const mobileOrder = useMemo(() => {
    const known = new Set(orderedNodeIds(graph));
    const rest = graph.nodes.filter((node) => !known.has(node.id)).map((node) => node.id);
    return [...orderedNodeIds(graph), ...rest];
  }, [graph]);

  function applyIssues(issues: GraphIssue[]) {
    const grouped = issuesByNode(issues);
    setNodes((current) => current.map((node) => ({
      ...node,
      data: { ...node.data, issue: grouped.get(node.id)?.map((issue) => issue.message).join(" ") ?? "" },
    })));
    const loose = issues.filter((issue) => !issue.nodeId).map((issue) => issue.message);
    setError(loose.join(" ") || (issues[0]?.message ?? "This workflow can't be published yet."));
  }

  function addStep(type: NodeType) {
    if (!canWrite) return;
    if (type === "trigger" && nodes.some((node) => node.data.stepType === "trigger")) {
      setError("A workflow has one trigger. Edit the one already on the canvas.");
      return;
    }
    const fields = defaultNodeData(type);
    const id = `n_${Math.random().toString(36).slice(2, 8)}`;
    const y = nodes.reduce((max, node) => Math.max(max, node.position.y), 0) + 140;
    setNodes((current) => [...current, {
      id,
      type: "step",
      position: { x: 280, y },
      data: { stepType: type, fields },
    }]);
    setSelected(id);
    setError("");
  }

  function patchFields(id: string, patch: Record<string, unknown>) {
    setNodes((current) => current.map((node) => {
      if (node.id !== id) return node;
      const fields = { ...node.data.fields, ...patch };
      return { ...node, data: { ...node.data, fields, issue: "" } };
    }));
  }

  function removeNode(id: string) {
    setNodes((current) => current.filter((node) => node.id !== id));
    setEdges((current) => current.filter((edge) => edge.source !== id && edge.target !== id));
    setSelected(null);
  }

  function setNext(source: string, target: string, handle?: string) {
    setEdges((current) => {
      const rest = current.filter((edge) => !(edge.source === source && (handle ? edge.sourceHandle === handle : !edge.sourceHandle || edge.sourceHandle === "default")));
      if (!target) return rest;
      return [...rest, { id: handle ? `${source}-${handle}-${target}` : `${source}-${target}`, source, target, sourceHandle: handle }];
    });
  }

  function onSave() {
    start(async () => {
      const result = await saveDraft(workflowId, graph, title);
      setNotice(result.ok ? result.message ?? "Draft saved." : "");
      setError(result.ok ? "" : result.error);
      if (result.ok) router.refresh();
    });
  }

  function onPublish() {
    const issues = validateGraph(graph);
    if (issues.length > 0) {
      applyIssues(issues);
      return;
    }
    start(async () => {
      const result = await publishWorkflow(workflowId, graph);
      if (!result.ok) {
        if (result.issues?.length) applyIssues(result.issues);
        else setError(result.error);
        return;
      }
      setError("");
      setNotice(result.message ?? "Published.");
      router.refresh();
    });
  }

  function onTest() {
    let payload: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(payloadText) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Payload must be an object.");
      payload = parsed as Record<string, unknown>;
    } catch (error) {
      setError(error instanceof Error ? error.message : "The test payload is not valid JSON.");
      return;
    }
    start(async () => {
      const result = await testDraft(workflowId, graph, payload);
      if (!result.ok || !result.data?.runId) {
        setError(result.ok ? "The test run did not start." : result.error);
        return;
      }
      router.push(`/app/runs/${result.data.runId}`);
    });
  }

  function onStatus(next: "live" | "paused" | "archived") {
    start(async () => {
      const result = await setWorkflowStatus(workflowId, next);
      setNotice(result.ok ? result.message ?? "" : "");
      setError(result.ok ? "" : result.error);
      if (result.ok) router.refresh();
    });
  }

  return (
    <div>
      <div className="page-head">
        <div style={{ flex: 1 }}>
          {canWrite ? (
            <input value={title} onChange={(event) => setTitle(event.target.value)} aria-label="Workflow name" style={{ fontSize: 26, fontWeight: 600, border: 0, background: "transparent", width: "100%" }} />
          ) : <h1>{title}</h1>}
          <p className="muted small">Draft edits stay off the live version until you publish. Status: {status}.</p>
        </div>
        <div className="actions">
          {canWrite ? <button className="btn" type="button" disabled={pending} onClick={onSave}>Save draft</button> : null}
          {canRun ? <button className="btn" type="button" disabled={pending} onClick={onTest}>Test run</button> : null}
          {canWrite ? <button className="btn-primary" type="button" disabled={pending} onClick={onPublish}>Publish</button> : null}
          {canWrite && status === "live" ? <button className="btn" type="button" disabled={pending} onClick={() => onStatus("paused")}>Pause</button> : null}
          {canWrite && status === "paused" ? <button className="btn" type="button" disabled={pending} onClick={() => onStatus("live")}>Resume</button> : null}
          {canArchive && status !== "archived" ? <button className="btn-bad" type="button" disabled={pending} onClick={() => onStatus("archived")}>Archive</button> : null}
        </div>
      </div>
      {error ? <div className="banner banner-bad">{error}</div> : null}
      {notice ? <div className="banner banner-ok">{notice}</div> : null}
      {!canWrite ? <p className="muted small">You can run this. Editing and publishing are limited to owners.</p> : null}

      <div className="builder">
        <div className="palette">
          <p className="small faint" style={{ marginTop: 0 }}>Steps</p>
          {PALETTE.map((item) => (
            <button key={item.type + item.title} type="button" disabled={!canWrite} onClick={() => addStep(item.type)}>
              <strong>{item.title}</strong>
              <div className="small muted">{item.blurb}</div>
            </button>
          ))}
        </div>
        <div>
          <div className="canvas-wrap">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={(connection) => {
                if (!canWrite) return;
                setEdges((current) => addEdge({ ...connection, id: edgeId(connection) }, current));
              }}
              onSelectionChange={({ nodes: picked }) => setSelected(picked[0]?.id ?? null)}
              fitView
              nodesDraggable={canWrite}
              nodesConnectable={canWrite}
              elementsSelectable
              deleteKeyCode={canWrite ? ["Backspace", "Delete"] : null}
              proOptions={{ hideAttribution: false }}
            >
              <Background gap={18} size={1} color="#d2cdc3" />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
          <div className="mobile-steps">
            <p className="small muted">On a small screen the canvas is a list. The same steps, in run order.</p>
            {mobileOrder.map((id, index) => {
              const node = nodes.find((item) => item.id === id);
              if (!node) return null;
              return (
                <button key={id} type="button" className="step-node" style={{ width: "100%", textAlign: "left" }} onClick={() => setSelected(id)}>
                  <div className="type">{index + 1}. {labelFor(node.data.stepType)}</div>
                  <strong>{node.data.fields.label}</strong>
                  <div className="summary">{nodeSummary(asWf(node), timeZone)}</div>
                </button>
              );
            })}
          </div>
        </div>
        <aside className="inspector">
          {selectedNode ? (
            <StepFields
              node={selectedNode}
              nodes={nodes}
              edges={edges}
              canWrite={canWrite}
              onChange={(patch) => patchFields(selectedNode.id, patch)}
              onRemove={() => removeNode(selectedNode.id)}
              onNext={(target, handle) => setNext(selectedNode.id, target, handle)}
            />
          ) : <p className="muted small">Select a step to edit it.</p>}
          <div className="field" style={{ marginTop: 16 }}>
            <span>Test payload</span>
            <textarea value={payloadText} onChange={(event) => setPayloadText(event.target.value)} disabled={!canRun} />
          </div>
          {versions.length > 0 ? (
            <div>
              <p className="small faint">Published versions</p>
              <ul className="small" style={{ paddingLeft: 16 }}>
                {versions.map((version) => (
                  <li key={version.id} style={{ marginBottom: 6 }}>
                    Version {version.version}
                    <span className="muted"> · {version.publishedAt}</span>
                    {canWrite ? (
                      <button
                        className="btn-quiet"
                        type="button"
                        disabled={pending}
                        onClick={() => start(async () => {
                          const result = await restoreVersion(workflowId, version.id);
                          setNotice(result.ok ? result.message ?? "" : "");
                          setError(result.ok ? "" : result.error);
                          if (result.ok) router.refresh();
                        })}
                      >
                        Copy into draft
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            </div>
          ) : <p className="small muted">Nothing published yet.</p>}
        </aside>
      </div>
    </div>
  );
}

function StepFields({
  node,
  nodes,
  edges,
  canWrite,
  onChange,
  onRemove,
  onNext,
}: {
  node: Node<StepData>;
  nodes: Node<StepData>[];
  edges: Edge[];
  canWrite: boolean;
  onChange: (patch: Record<string, unknown>) => void;
  onRemove: () => void;
  onNext: (target: string, handle?: string) => void;
}) {
  const data = node.data.fields;
  const others = nodes.filter((item) => item.id !== node.id);
  const disabled = !canWrite;
  const text = (key: string) => String(data[key] ?? "");
  const outgoing = (handle?: string) => edges.find((edge) => edge.source === node.id && (handle ? edge.sourceHandle === handle : edge.sourceHandle !== "yes" && edge.sourceHandle !== "no"))?.target ?? "";

  return (
    <div>
      <p className="small faint" style={{ marginTop: 0 }}>{labelFor(node.data.stepType)}</p>
      <label className="field"><span>Label</span><input value={text("label")} disabled={disabled} onChange={(event) => onChange({ label: event.target.value })} /></label>
      {node.data.stepType === "trigger" ? (
        <>
          <Select label="Trigger" value={text("triggerKind")} disabled={disabled} options={[["manual", "Manual"], ["form", "Form"], ["email", "Incoming email"], ["schedule", "Schedule"], ["webhook", "Webhook"]]} onChange={(value) => onChange({ triggerKind: value })} />
          {data.triggerKind === "form" ? <Select label="Form" value={text("formKey")} disabled={disabled} options={[["lead", "Lead form"], ["support", "Support form"], ["contact", "Contact form"]]} onChange={(value) => onChange({ formKey: value })} /> : null}
          {data.triggerKind === "schedule" ? (
            <>
              <Select label="Schedule" value={text("scheduleKind") || "weekly"} disabled={disabled} options={[["hourly", "Hourly"], ["daily", "Daily"], ["weekly", "Weekly"]]} onChange={(value) => onChange({ scheduleKind: value })} />
              {data.scheduleKind === "weekly" ? <Select label="Day" value={String(data.weekday ?? 1)} disabled={disabled} options={[["1", "Monday"], ["2", "Tuesday"], ["3", "Wednesday"], ["4", "Thursday"], ["5", "Friday"], ["6", "Saturday"], ["0", "Sunday"]]} onChange={(value) => onChange({ weekday: Number(value) })} /> : null}
              {data.scheduleKind !== "hourly" ? <NumberField label="Hour" value={Number(data.hour ?? 8)} disabled={disabled} onChange={(value) => onChange({ hour: value })} /> : null}
              <NumberField label="Minute" value={Number(data.minute ?? 0)} disabled={disabled} onChange={(value) => onChange({ minute: value })} />
            </>
          ) : null}
        </>
      ) : null}
      {node.data.stepType === "condition" ? (
        <>
          <label className="field"><span>Field</span><input value={text("left")} disabled={disabled} onChange={(event) => onChange({ left: event.target.value })} /></label>
          <Select label="Comparison" value={text("op")} disabled={disabled} options={COMPARE_OPTIONS.map((item) => [item.value, item.label])} onChange={(value) => onChange({ op: value })} />
          {data.op !== "exists" && data.op !== "empty" ? <label className="field"><span>Value</span><input value={text("right")} disabled={disabled} onChange={(event) => onChange({ right: event.target.value })} /></label> : null}
          <Select label="Yes goes to" value={outgoing("yes")} disabled={disabled} options={[["", "Not connected"], ...others.map((item) => [item.id, item.data.fields.label] as [string, string])]} onChange={(value) => onNext(value, "yes")} />
          <Select label="No goes to" value={outgoing("no")} disabled={disabled} options={[["", "Not connected"], ...others.map((item) => [item.id, item.data.fields.label] as [string, string])]} onChange={(value) => onNext(value, "no")} />
        </>
      ) : (
        <Select label="Then" value={outgoing()} disabled={disabled} options={[["", "End, or connect on the canvas"], ...others.map((item) => [item.id, item.data.fields.label] as [string, string])]} onChange={(value) => onNext(value)} />
      )}
      {node.data.stepType === "classify" ? (
        <>
          <Select label="Classifier" value={text("mode") || "email"} disabled={disabled} options={[["email", "Email category"], ["support", "Help article"]]} onChange={(value) => onChange({ mode: value })} />
          <label className="field"><span>Text</span><textarea value={sourceText(data.source)} disabled={disabled} onChange={(event) => onChange({ source: parseSource(event.target.value) })} /></label>
        </>
      ) : null}
      {node.data.stepType === "validate" ? (
        <>
          <label className="field"><span>Field</span><input value={text("field")} disabled={disabled} onChange={(event) => onChange({ field: event.target.value })} /></label>
          <label className="field"><span>Message when it fails</span><input value={text("message")} disabled={disabled} onChange={(event) => onChange({ message: event.target.value })} /></label>
        </>
      ) : null}
      {node.data.stepType === "email.send" ? (
        <>
          <label className="field"><span>To</span><input value={text("to")} disabled={disabled} onChange={(event) => onChange({ to: event.target.value })} /></label>
          <label className="field"><span>Subject</span><input value={text("subject")} disabled={disabled} onChange={(event) => onChange({ subject: event.target.value })} /></label>
          <label className="field"><span>Body</span><textarea value={text("body")} disabled={disabled} onChange={(event) => onChange({ body: event.target.value })} /></label>
        </>
      ) : null}
      {node.data.stepType === "table.row" ? (
        <>
          <label className="field"><span>Table</span><input value={text("tableName")} disabled={disabled} onChange={(event) => onChange({ tableName: event.target.value })} /></label>
          <label className="field"><span>Columns, one per line as Name=value</span><textarea value={cellsText(data.cells)} disabled={disabled} onChange={(event) => onChange({ cells: parseCells(event.target.value) })} /></label>
        </>
      ) : null}
      {node.data.stepType === "task.create" ? (
        <>
          <label className="field"><span>Title</span><input value={text("title")} disabled={disabled} onChange={(event) => onChange({ title: event.target.value })} /></label>
          <NumberField label="Due in days" value={Number(data.dueDays ?? 1)} disabled={disabled} onChange={(value) => onChange({ dueDays: value })} />
        </>
      ) : null}
      {node.data.stepType === "wait" ? (
        <>
          <NumberField label="Amount" value={Number(data.amount ?? 0)} disabled={disabled} onChange={(value) => onChange({ amount: value })} />
          <Select label="Unit" value={text("unit") || "hours"} disabled={disabled} options={[["minutes", "Minutes"], ["hours", "Hours"], ["days", "Days"]]} onChange={(value) => onChange({ unit: value })} />
        </>
      ) : null}
      {node.data.stepType === "log" ? <label className="field"><span>Message</span><textarea value={text("message")} disabled={disabled} onChange={(event) => onChange({ message: event.target.value })} /></label> : null}
      {node.data.stepType === "support.update" ? (
        <>
          <Select label="Status" value={text("status")} disabled={disabled} options={[["", "Leave it"], ["Open", "Open"], ["Waiting", "Waiting"], ["Resolved", "Resolved"]]} onChange={(value) => onChange({ status: value })} />
          <label className="field"><span>Assignment</span><input type="checkbox" checked={data.assign === true} disabled={disabled} onChange={(event) => onChange({ assign: event.target.checked })} /></label>
        </>
      ) : null}
      {node.data.stepType === "report.generate" ? <label className="field"><span>Report</span><input value={text("reportType")} disabled={disabled} onChange={(event) => onChange({ reportType: event.target.value })} /></label> : null}
      {["lead.upsert", "support.open", "support.draft"].includes(node.data.stepType) ? (
        <p className="small muted">Templates such as {"{{payload.email}}"} are filled when the run starts. Empty fields use the payload.</p>
      ) : null}
      {canWrite ? <button className="btn-bad" type="button" onClick={onRemove}>Remove step</button> : null}
    </div>
  );
}

function Select({ label, value, options, disabled, onChange }: { label: string; value: string; options: Array<[string, string]>; disabled: boolean; onChange: (value: string) => void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
        {options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}
      </select>
    </label>
  );
}

function NumberField({ label, value, disabled, onChange }: { label: string; value: number; disabled: boolean; onChange: (value: number) => void }) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type="number" value={Number.isFinite(value) ? value : 0} disabled={disabled} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

function StepNode({ data, selected }: NodeProps<Node<StepData>>) {
  const summary = nodeSummary({ id: "", type: data.stepType, position: { x: 0, y: 0 }, data: data.fields });
  return (
    <div className={`step-node${selected ? " is-selected" : ""}${data.issue ? " has-issue" : ""}`}>
      <Handle type="target" position={Position.Top} />
      <div className="type">{labelFor(data.stepType)}</div>
      <strong>{data.fields.label}</strong>
      <div className="summary">{summary}</div>
      {data.issue ? <div className="issue">{data.issue}</div> : null}
      {data.stepType === "condition" ? (
        <>
          <Handle type="source" id="yes" position={Position.Bottom} style={{ left: "30%" }} />
          <Handle type="source" id="no" position={Position.Bottom} style={{ left: "70%" }} />
        </>
      ) : <Handle type="source" position={Position.Bottom} />}
    </div>
  );
}

function labelFor(type: NodeType): string {
  return PALETTE.find((item) => item.type === type)?.title ?? type;
}

function toNodes(graph: Graph, issues: Record<string, string>): Node<StepData>[] {
  return graph.nodes.map((node) => ({
    id: node.id,
    type: "step",
    position: node.position,
    data: { stepType: node.type, fields: { ...node.data }, issue: issues[node.id] ?? "" },
  }));
}

function toEdges(graph: Graph): Edge[] {
  return graph.edges.map((edge) => ({
    id: edge.id,
    source: edge.source,
    target: edge.target,
    sourceHandle: edge.sourceHandle ?? undefined,
  }));
}

function toGraph(nodes: Node<StepData>[], edges: Edge[]): Graph {
  return {
    nodes: nodes.map((node) => ({
      id: node.id,
      type: node.data.stepType,
      position: { x: node.position.x, y: node.position.y },
      data: node.data.fields,
    })),
    edges: edges.map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle ?? null,
    })),
  };
}

function asWf(node: Node<StepData>): WfNode {
  return { id: node.id, type: node.data.stepType, position: node.position, data: node.data.fields };
}

function initialPayload(graph: Graph): Record<string, unknown> {
  const trigger = graph.nodes.find((node) => node.type === "trigger");
  return samplePayload(String(trigger?.data.triggerKind ?? "manual"), String(trigger?.data.formKey ?? ""));
}

function edgeId(connection: Connection): string {
  return connection.sourceHandle ? `${connection.source}-${connection.sourceHandle}-${connection.target}` : `${connection.source}-${connection.target}`;
}

function sourceText(value: unknown): string {
  return Array.isArray(value) ? value.map(String).join("\n") : String(value ?? "");
}

function parseSource(value: string): string | string[] {
  const lines = value.split("\n").map((line) => line.trim()).filter(Boolean);
  return lines.length > 1 ? lines : value;
}

function cellsText(value: unknown): string {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  return Object.entries(value as Record<string, unknown>).map(([key, cell]) => `${key}=${String(cell ?? "")}`).join("\n");
}

function parseCells(value: string): Record<string, string> {
  const cells: Record<string, string> = {};
  for (const line of value.split("\n")) {
    const index = line.indexOf("=");
    if (index <= 0) continue;
    cells[line.slice(0, index).trim()] = line.slice(index + 1).trim();
  }
  return cells;
}

