// Top-level page: composes <ControlRail> + <Stage> inside the exact
// <main class="main">/rail+stage grid from v0.1 (glyph-mosaic_20.html
// `<main>` ~line 105 and `<header>` ~line 99). Wires useMosaicState (state
// hook) to both children, and Stage's render result / canvas source back
// into the rail's meta block and export button.
//
// Export SVG (Task 9): renderMosaicSVG reruns the same decision core as the
// canvas render and emits a vector SVG string, so the exported file matches
// the on-screen mosaic exactly. The current render source (image or video
// frame) is captured via Stage's setSource callback, mirroring how
// registerExportPng hands the canvas's toBlob up to this handler.

"use client";

import { useCallback, useRef, useState } from "react";
import { ControlRail } from "@/components/ControlRail";
import { Stage, SourceKind } from "@/components/Stage";
import { useMosaicState, PresetName } from "@/hooks/useMosaicState";
import { RenderResult } from "@/lib/engine/types";
import { renderMosaicSVG } from "@/lib/export/svg";

export default function Page() {
  const { state, set, applyPreset, reseed, activePreset } = useMosaicState();
  const [meta, setMeta] = useState<RenderResult | null>(null);
  const [sourceKind, setSourceKind] = useState<SourceKind>("image");
  const [suggestion, setSuggestion] = useState<{
    name: PresetName;
    text: string;
  } | null>(null);
  const exportPngRef = useRef<() => void>(() => {});
  const sourceRef = useRef<CanvasImageSource | null>(null);

  const registerExportPng = useCallback((fn: () => void) => {
    exportPngRef.current = fn;
  }, []);

  const onExportPng = useCallback(() => {
    exportPngRef.current();
  }, []);

  const setRenderSource = useCallback((source: CanvasImageSource | null) => {
    sourceRef.current = source;
  }, []);

  const onExportSvg = useCallback(() => {
    const source = sourceRef.current;
    if (!source) return;
    const svg = renderMosaicSVG(state, source);
    const blob = new Blob([svg], { type: "image/svg+xml" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `pixel-image-generator_${state.res}.svg`;
    a.click();
    URL.revokeObjectURL(a.href);
  }, [state]);

  return (
    <>
      <header>
        <span>Pixel Image Generator</span>
        <span>
          <b>Glyph Halftone Renderer</b>
        </span>
        <span className="v">v0.2</span>
      </header>

      <main>
        <ControlRail
          state={state}
          set={set}
          applyPreset={applyPreset}
          activePreset={activePreset}
          reseed={reseed}
          onExportPng={onExportPng}
          onExportSvg={onExportSvg}
          meta={meta}
          suggestedPreset={suggestion?.name ?? null}
          suggestText={suggestion?.text}
        />
        <Stage
          state={state}
          setSource={setRenderSource}
          onResult={setMeta}
          sourceKind={sourceKind}
          setSourceKind={setSourceKind}
          registerExportPng={registerExportPng}
          onSuggestPreset={setSuggestion}
        />
      </main>
    </>
  );
}
