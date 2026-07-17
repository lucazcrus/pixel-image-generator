import { describe, it, expect } from "vitest";
import { clampSpan as clampSpanShared } from "@/lib/export/capture";
import { clampSpan, GIF_MAX_SPAN } from "@/lib/export/gif/capture";

describe("shared clampSpan", () => {
  it("caps the span at maxSpan", () => {
    expect(clampSpanShared(2, 20, 5).outSec).toBe(7);
    expect(clampSpanShared(2, 40, 30).outSec).toBe(32);
  });
  it("leaves a short span unchanged", () => {
    expect(clampSpanShared(1, 3, 5).outSec).toBe(3);
    expect(clampSpanShared(1, 20, 30).outSec).toBe(20);
  });
  it("passes inSec through unchanged", () => {
    expect(clampSpanShared(2, 20, 5).inSec).toBe(2);
  });
});

describe("GIF clampSpan wrapper", () => {
  it("still caps at 5 seconds", () => {
    expect(clampSpan(2, 20).outSec).toBe(7);
    expect(GIF_MAX_SPAN).toBe(5);
  });
  it("leaves a short span unchanged", () => {
    expect(clampSpan(1, 3).outSec).toBe(3);
  });
});
