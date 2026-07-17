// Covers the "last-clicked preset" UI state added to useMosaicState, which
// mirrors v0.1's applyPreset() (glyph-mosaic_20.html lines 578-584): it
// toggles `.active` onto the clicked button unconditionally and never
// re-derives it from state, so the highlight persists after a slider tweak.
import { describe, it, expect } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useMosaicState } from "@/hooks/useMosaicState";

describe("useMosaicState activePreset", () => {
  it("starts with no active preset", () => {
    const { result } = renderHook(() => useMosaicState());
    expect(result.current.activePreset).toBeNull();
  });

  it("sets activePreset to the last-clicked preset name", () => {
    const { result } = renderHook(() => useMosaicState());
    act(() => {
      result.current.applyPreset("pattern");
    });
    expect(result.current.activePreset).toBe("pattern");
  });

  it("keeps the last-clicked preset highlighted after a slider tweak", () => {
    const { result } = renderHook(() => useMosaicState());
    act(() => {
      result.current.applyPreset("illustration");
    });
    act(() => {
      result.current.set("flow", 0.42);
    });
    expect(result.current.activePreset).toBe("illustration");
    expect(result.current.state.flow).toBe(0.42);
  });

  it("switches activePreset when a different preset is clicked", () => {
    const { result } = renderHook(() => useMosaicState());
    act(() => {
      result.current.applyPreset("illustration");
    });
    act(() => {
      result.current.applyPreset("expressive");
    });
    expect(result.current.activePreset).toBe("expressive");
  });
});
