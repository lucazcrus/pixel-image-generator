import { describe, it, expect } from "vitest";
import {
  isMp4Supported,
  evenDims,
  bitrateFor,
  exportMp4,
  MP4_MAX_SPAN,
  MP4_UNSUPPORTED_MESSAGE,
} from "@/lib/export/mp4/encode";
import { defaultState } from "@/hooks/defaultState";

describe("evenDims", () => {
  it("rounds odd dimensions up to even", () => {
    expect(evenDims(639, 361)).toEqual({ width: 640, height: 362 });
  });
  it("leaves even dimensions unchanged", () => {
    expect(evenDims(640, 360)).toEqual({ width: 640, height: 360 });
  });
});

describe("bitrateFor", () => {
  it("scales with pixels and fps", () => {
    // 640*360*24*0.15 = 829,440 → clamped up to the 1 Mbps floor
    expect(bitrateFor(640, 360, 24)).toBe(1_000_000);
    // 1280*720*30*0.15 = 4,147,200 → within range
    expect(bitrateFor(1280, 720, 30)).toBe(4_147_200);
  });
  it("clamps to the 12 Mbps ceiling", () => {
    expect(bitrateFor(3840, 2160, 30)).toBe(12_000_000);
  });
});

describe("MP4 support detection", () => {
  it("is unsupported under jsdom (no WebCodecs)", () => {
    expect(isMp4Supported()).toBe(false);
  });
  it("exportMp4 rejects with the unsupported message", async () => {
    const v = document.createElement("video");
    await expect(
      exportMp4(v, defaultState, { inSec: 0, outSec: 1, fps: 24 }, () => {})
    ).rejects.toThrow(MP4_UNSUPPORTED_MESSAGE);
  });
  it("caps the span at 30 seconds", () => {
    expect(MP4_MAX_SPAN).toBe(30);
  });
});
