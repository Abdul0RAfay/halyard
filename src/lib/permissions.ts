export type Role = "owner" | "operator" | "viewer";

export type Action =
  | "workflow.write"
  | "workflow.delete"
  | "workflow.run"
  | "connection.write"
  | "settings.write"
  | "queue.write"
  | "read";

const ALLOW: Record<Role, Action[]> = {
  owner: ["workflow.write", "workflow.delete", "workflow.run", "connection.write", "settings.write", "queue.write", "read"],
  operator: ["workflow.run", "queue.write", "read"],
  viewer: ["read"],
};

export function can(role: Role, action: Action): boolean {
  return ALLOW[role].includes(action);
}
