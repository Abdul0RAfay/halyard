export function publicError(error: unknown, fallback = "Something went wrong."): string {
  const texts: string[] = [];
  const seen = new Set<unknown>();
  let current: unknown = error;
  while (current && typeof current === "object" && !seen.has(current)) {
    seen.add(current);
    const record = current as { message?: unknown; name?: unknown; cause?: unknown };
    texts.push(`${String(record.name ?? "")} ${String(record.message ?? "")}`);
    current = record.cause;
  }
  const blob = texts.join(" \n ");
  if (/MONGODB_URI|mongodb(\+srv)?:\/\//i.test(blob)) {
    return blob.includes("MONGODB_URI is not set") ? "The database is not configured." : "The database is not reachable.";
  }
  if (/Mongo(Network|ServerSelection|NotConnected)|ECONNREFUSED|ENOTFOUND/.test(blob)) {
    return "The database is not reachable.";
  }
  if (error instanceof Error && error.message && error.message.length < 200 && !/mongodb/i.test(error.message)) {
    return error.message;
  }
  return fallback;
}

export function isNextRedirect(error: unknown): boolean {
  return Boolean(
    error &&
      typeof error === "object" &&
      "digest" in error &&
      String((error as { digest?: unknown }).digest).startsWith("NEXT_REDIRECT"),
  );
}
