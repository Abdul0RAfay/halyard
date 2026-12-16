export class StepError extends Error {
  readonly transient: boolean;

  constructor(message: string, transient: boolean) {
    super(message);
    this.name = "StepError";
    this.transient = transient;
  }
}

export class DuplicateRunError extends Error {
  constructor() {
    super("A run with this idempotency key already exists");
    this.name = "DuplicateRunError";
  }
}

export function isTransientError(error: unknown): boolean {
  if (error instanceof StepError) return error.transient;
  if (!(error instanceof Error)) return false;
  const code = "code" in error ? String((error as { code?: unknown }).code ?? "") : "";
  if (["ECONNRESET", "ETIMEDOUT", "EAI_AGAIN", "ECONNREFUSED"].includes(code)) return true;
  return error.name === "MongoNetworkError" || error.name === "MongoServerSelectionError";
}
