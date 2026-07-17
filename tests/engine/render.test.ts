import { describe, it, expect } from "vitest";
import { renderMosaic } from "@/lib/engine/render";
import { defaultState } from "@/hooks/defaultState";

// Minimal: assert the function is callable and returns counts.
// Full visual parity is verified by the manual smoke test.
describe("renderMosaic", () => {
  it("returns a RenderResult with grid dims", () => {
    const cv = document.createElement("canvas");
    const ctx = cv.getContext("2d")!;
    const src = document.createElement("canvas");
    src.width = 40;
    src.height = 20;
    const r = renderMosaic(ctx, src, { ...defaultState, res: 40 });
    expect(r.cols).toBe(40);
    expect(r.rows).toBe(20);
    expect(r.total).toBeGreaterThanOrEqual(r.used);
  });
});
