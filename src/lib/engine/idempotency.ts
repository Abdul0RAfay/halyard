export async function createOnce<T>(options: {
  find: () => Promise<T | null>;
  create: () => Promise<T>;
  isDuplicate: (error: unknown) => boolean;
}): Promise<T> {
  const existing = await options.find();
  if (existing) return existing;
  try {
    return await options.create();
  } catch (error) {
    if (!options.isDuplicate(error)) throw error;
    const again = await options.find();
    if (again) return again;
    throw error;
  }
}

export function isMongoDuplicate(error: unknown): boolean {
  return Boolean(error && typeof error === "object" && "code" in error && (error as { code?: unknown }).code === 11000);
}
