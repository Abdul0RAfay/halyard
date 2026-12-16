export type EvalContext = {
  payload: Record<string, unknown>;
  steps: Record<string, unknown>;
  vars: Record<string, unknown>;
};

export function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function getPath(root: unknown, path: string): unknown {
  const parts = path.split(".").map((part) => part.trim()).filter(Boolean);
  let current: unknown = root;
  for (const part of parts) {
    if (current == null || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

export function isBlank(value: unknown): boolean {
  return value == null || (typeof value === "string" && value.trim() === "");
}

export function renderString(template: string, ctx: EvalContext): string {
  return template.replace(/\{\{\s*([^}]+?)\s*\}\}/g, (_match, path: string) => {
    const value = getPath(ctx, path.trim());
    return value == null ? "" : String(value);
  });
}

export function resolvePath(raw: unknown, ctx: EvalContext): unknown {
  if (typeof raw !== "string") return raw;
  const path = raw.trim().replace(/^\{\{\s*/, "").replace(/\s*\}\}$/, "");
  return getPath(ctx, path);
}

/** Literals stay literals. Paths and {{ }} templates resolve. */
export function resolveOperand(raw: unknown, ctx: EvalContext): unknown {
  if (typeof raw !== "string") return raw;
  const trimmed = raw.trim();
  if (trimmed.includes("{{")) {
    const exact = trimmed.match(/^\{\{\s*([^}]+?)\s*\}\}$/);
    if (exact) return getPath(ctx, exact[1].trim());
    return renderString(trimmed, ctx);
  }
  if (/^(payload|steps|vars)\./.test(trimmed)) return getPath(ctx, trimmed);
  return raw;
}

export function compare(left: unknown, op: string, right: unknown): boolean {
  if (op === "exists") return !isBlank(left);
  if (op === "empty") return isBlank(left);

  if (op === "gt" || op === "gte" || op === "lt" || op === "lte") {
    const leftNumber = typeof left === "number" ? left : Number(String(left).trim());
    const rightNumber = typeof right === "number" ? right : Number(String(right).trim());
    if (Number.isNaN(leftNumber) || Number.isNaN(rightNumber)) return false;
    if (op === "gt") return leftNumber > rightNumber;
    if (op === "gte") return leftNumber >= rightNumber;
    if (op === "lt") return leftNumber < rightNumber;
    return leftNumber <= rightNumber;
  }

  const leftText = left == null ? "" : String(left);
  const rightText = right == null ? "" : String(right);
  if (op === "eq") return leftText.toLowerCase() === rightText.toLowerCase();
  if (op === "neq") return leftText.toLowerCase() !== rightText.toLowerCase();
  if (op === "contains") return leftText.toLowerCase().includes(rightText.toLowerCase());
  throw new Error(`Unknown comparison "${op}"`);
}

export function renderValue(value: unknown, ctx: EvalContext): unknown {
  if (typeof value === "string") {
    const exact = value.trim().match(/^\{\{\s*([^}]+?)\s*\}\}$/);
    if (exact) return getPath(ctx, exact[1].trim());
    if (value.includes("{{")) return renderString(value, ctx);
    return value;
  }
  if (Array.isArray(value)) return value.map((item) => renderValue(item, ctx));
  if (value && typeof value === "object") {
    const output: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      output[key] = renderValue(item, ctx);
    }
    return output;
  }
  return value;
}

export function textFrom(source: unknown, ctx: EvalContext): string {
  const paths = Array.isArray(source) ? source : [source];
  return paths
    .map((path) => {
      const value = resolvePath(path, ctx);
      return value == null ? "" : String(value);
    })
    .filter((part) => part.trim() !== "")
    .join("\n");
}

export function parseAddress(raw: string): { name: string; email: string } {
  const match = raw.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (!match) return { name: "", email: raw.trim() };
  return {
    name: match[1].replace(/^"|"$/g, "").trim(),
    email: match[2].trim(),
  };
}

export function makeId(): string {
  return globalThis.crypto.randomUUID();
}

export function pad(value: number): string {
  return String(value).padStart(2, "0");
}
