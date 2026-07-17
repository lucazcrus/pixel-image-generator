import { describe, it, expect } from "vitest";
import { mulberry32, computeGrid } from "@/lib/engine/decide";

describe("decide helpers", () => {
  it("mulberry32 is deterministic for a seed", () => {
    const a = mulberry32(1234), b = mulberry32(1234);
    expect(a()).toBe(b());
    expect(a()).toBe(b());
  });
  it("computeGrid keeps aspect ratio and floors cell at 6", () => {
    const g = computeGrid(1000, 500, 96);
    expect(g.cols).toBe(96);
    expect(g.rows).toBe(48);
    expect(g.cell).toBeGreaterThanOrEqual(6);
  });
});
