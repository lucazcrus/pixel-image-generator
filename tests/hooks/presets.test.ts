import { describe, it, expect } from "vitest";
import { PRESETS } from "@/hooks/useMosaicState";

describe("presets", () => {
  it("illustration preset turns outline on", () => {
    expect(PRESETS.illustration.outline).toBe(true);
  });
  it("controlled preset uses expressive 0", () => {
    expect(PRESETS.controlled.expressive).toBe(0);
  });
  it("illustration preset matches source values exactly", () => {
    expect(PRESETS.illustration).toEqual({
      flow: 1.0,
      sep: 0.8,
      emphasis: 0.6,
      expressive: 0.25,
      vibrant: 0.55,
      spread: 0.85,
      outline: true,
      outlineW: 1,
      contour: 0.7,
    });
  });
  it("pattern preset matches source values exactly", () => {
    expect(PRESETS.pattern).toEqual({
      flow: 0.85,
      sep: 0.45,
      emphasis: 0.4,
      expressive: 0.85,
      vibrant: 0.65,
      spread: 0.85,
      outline: false,
    });
  });
  it("controlled preset matches source values exactly", () => {
    expect(PRESETS.controlled).toEqual({
      flow: 1.0,
      sep: 0.8,
      emphasis: 0.7,
      expressive: 0.0,
      vibrant: 0.5,
      spread: 0.8,
      outline: false,
    });
  });
  it("expressive preset matches source values exactly", () => {
    expect(PRESETS.expressive).toEqual({
      flow: 0.8,
      sep: 0.4,
      emphasis: 0.35,
      expressive: 1.0,
      vibrant: 0.7,
      spread: 0.9,
      outline: false,
    });
  });
});
