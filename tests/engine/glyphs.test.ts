import { describe, it, expect } from "vitest";
import { GLYPHS, measureGlyphs } from "@/lib/engine/glyphs";

describe("glyphs", () => {
  it("has 8 glyphs", () => {
    expect(GLYPHS.length).toBe(8);
  });
  it("is sorted light→dense by coverage after measure", () => {
    measureGlyphs();
    for (let i = 1; i < GLYPHS.length; i++) {
      expect(GLYPHS[i].coverage!).toBeGreaterThanOrEqual(GLYPHS[i - 1].coverage!);
    }
  });
});
