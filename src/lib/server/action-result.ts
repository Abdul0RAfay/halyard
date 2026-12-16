import type { GraphIssue } from "@/lib/engine/types";
import type { FieldErrors } from "@/lib/forms";

export type ActionResult<T = undefined> =
  | { ok: true; message?: string; data?: T }
  | { ok: false; error: string; fieldErrors?: FieldErrors; issues?: GraphIssue[] };
