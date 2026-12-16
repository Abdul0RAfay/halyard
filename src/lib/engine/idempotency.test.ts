import { describe, expect, it } from "vitest";
import { createOnce, isMongoDuplicate } from "./idempotency";

describe("createOnce", () => {
  it("returns the first record on a second call", async () => {
    let stored: { id: string } | null = null;
    let creates = 0;
    const run = () => createOnce({
      find: async () => stored,
      create: async () => {
        creates += 1;
        stored = { id: "row-1" };
        return stored;
      },
      isDuplicate: isMongoDuplicate,
    });
    const first = await run();
    const second = await run();
    expect(second).toEqual(first);
    expect(creates).toBe(1);
  });

  it("returns the winning record when create hits a duplicate key", async () => {
    const winner = { id: "row-1" };
    let visible = false;
    const result = await createOnce({
      find: async () => (visible ? winner : null),
      create: async () => {
        visible = true;
        throw { code: 11000 };
      },
      isDuplicate: isMongoDuplicate,
    });
    expect(result).toEqual(winner);
    expect(isMongoDuplicate({ code: 11000 })).toBe(true);
    expect(isMongoDuplicate(new Error("nope"))).toBe(false);
  });
});
