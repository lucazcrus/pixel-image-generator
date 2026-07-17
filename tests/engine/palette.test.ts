import { describe, it, expect } from "vitest";
import { PALETTE, HUES, ENABLED, snapTier } from "@/lib/engine/palette";

describe("palette", () => {
  it("has 6 hues × 4 tiers", () => {
    expect(HUES.length).toBe(6);
    for (const h of HUES) expect(PALETTE[h].length).toBe(4);
  });
  it("snapTier never returns a disabled tier", () => {
    for (const h of HUES) {
      for (let t = 0; t < 4; t++) {
        expect(ENABLED[h]).toContain(snapTier(h, t));
      }
    }
  });
  it("snapTier picks the nearest enabled tier", () => {
    // pink disables [1,2]; asking for tier 2 snaps to 0 or 3, both distance 1 or 2 → nearest is 3? dist(2,0)=2 dist(2,3)=1 → 3
    expect(snapTier("pink", 2)).toBe(3);
    expect(snapTier("pink", 1)).toBe(0);
  });
});
