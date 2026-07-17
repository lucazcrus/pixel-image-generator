// Mosaic state hook + style presets. Ported from the `S` state object,
// `PRESETS`, `applyPreset`, and the reseed button handler in
// glyph-mosaic_20.html (search: "// ---- Style presets" around line 571,
// and `document.getElementById("reseed").onclick` around line 596).

"use client";

import { useCallback, useState } from "react";
import { MosaicState } from "@/lib/engine/types";
import { defaultState } from "./defaultState";

// Verbatim from glyph-mosaic_20.html PRESETS (~line 571).
export const PRESETS = {
  illustration: {
    flow: 1.0,
    sep: 0.8,
    emphasis: 0.6,
    expressive: 0.25,
    vibrant: 0.55,
    spread: 0.85,
    outline: true,
    outlineW: 1,
    contour: 0.7,
  },
  pattern: {
    flow: 0.85,
    sep: 0.45,
    emphasis: 0.4,
    expressive: 0.85,
    vibrant: 0.65,
    spread: 0.85,
    outline: false,
  },
  controlled: {
    flow: 1.0,
    sep: 0.8,
    emphasis: 0.7,
    expressive: 0.0,
    vibrant: 0.5,
    spread: 0.8,
    outline: false,
  },
  expressive: {
    flow: 0.8,
    sep: 0.4,
    emphasis: 0.35,
    expressive: 1.0,
    vibrant: 0.7,
    spread: 0.9,
    outline: false,
  },
} as const satisfies Record<string, Partial<MosaicState>>;

export type PresetName = keyof typeof PRESETS;

export function useMosaicState() {
  const [state, setState] = useState<MosaicState>(defaultState);
  // UI-only "last clicked preset" tracking. Mirrors v0.1's applyPreset()
  // (lines 578-584), which toggles `.active` onto the clicked button
  // unconditionally and never re-derives it from state, so the highlight
  // persists after the user tweaks a slider (not re-derived on `set`).
  const [activePreset, setActivePreset] = useState<PresetName | null>(null);

  const set = useCallback(
    <K extends keyof MosaicState>(key: K, value: MosaicState[K]) => {
      setState((prev) => ({ ...prev, [key]: value }));
    },
    []
  );

  const applyPreset = useCallback((name: PresetName) => {
    setState((prev) => ({ ...prev, ...PRESETS[name] }));
    setActivePreset(name);
  }, []);

  const reseed = useCallback(() => {
    setState((prev) => ({ ...prev, seed: Math.floor(Math.random() * 1e6) }));
  }, []);

  return { state, set, applyPreset, reseed, activePreset };
}
