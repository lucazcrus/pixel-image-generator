import { describe, it, expect } from "vitest";
import { clampSpan } from "@/lib/export/gif/capture";

describe("clampSpan", () => {
  it("caps the span at 5 seconds", () => {
    expect(clampSpan(2, 20).outSec).toBe(7);
  });
  it("leaves a short span unchanged", () => {
    expect(clampSpan(1, 3).outSec).toBe(3);
  });
});
