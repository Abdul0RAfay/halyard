import { describe, expect, it } from "vitest";
import { can } from "./permissions";

describe("roles", () => {
  it("lets a viewer read and nothing else", () => {
    expect(can("viewer", "read")).toBe(true);
    expect(can("viewer", "workflow.write")).toBe(false);
    expect(can("viewer", "workflow.run")).toBe(false);
    expect(can("viewer", "queue.write")).toBe(false);
  });

  it("lets an operator run work but not delete workflows or change connections", () => {
    expect(can("operator", "workflow.run")).toBe(true);
    expect(can("operator", "queue.write")).toBe(true);
    expect(can("operator", "workflow.delete")).toBe(false);
    expect(can("operator", "workflow.write")).toBe(false);
    expect(can("operator", "connection.write")).toBe(false);
  });

  it("lets an owner publish, delete, and change connections", () => {
    expect(can("owner", "workflow.write")).toBe(true);
    expect(can("owner", "workflow.delete")).toBe(true);
    expect(can("owner", "connection.write")).toBe(true);
    expect(can("owner", "settings.write")).toBe(true);
  });
});
