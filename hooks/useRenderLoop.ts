// Render-loop hook: schedules `renderMosaic` on a requestAnimationFrame
// whenever `source` or `state` change. Ported behavior from the
// `schedule()`/rAF pattern in glyph-mosaic_20.html (search: "function schedule").

"use client";

import { RefObject, useEffect, useState } from "react";
import { renderMosaic } from "@/lib/engine/render";
import { MosaicState, RenderResult } from "@/lib/engine/types";

function sameResult(a: RenderResult | null, b: RenderResult): boolean {
  return (
    a !== null &&
    a.cols === b.cols &&
    a.rows === b.rows &&
    a.used === b.used &&
    a.total === b.total
  );
}

export function useRenderLoop(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  source: CanvasImageSource | null | undefined,
  state: MosaicState,
  tick: number = 0
): RenderResult | null {
  const [result, setResult] = useState<RenderResult | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !source) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Render synchronously (no inner requestAnimationFrame hop): `tick` is
    // itself already rAF-paced by the caller (Stage's frameTick loop for
    // video/camera), so scheduling a second, nested rAF here just adds an
    // extra frame of latency per tick without smoothing anything.
    const r = renderMosaic(ctx, source, state);
    // Only push a new result up (via setResult -> Stage's onResult effect
    // -> the parent's setMeta) when the reported stats actually changed.
    // renderMosaic returns a fresh object every call, so during video/camera
    // playback `tick` bumps every animation frame and this effect re-runs
    // every frame — without this guard, setResult (and the parent-level
    // setMeta it triggers) would also fire every frame purely from object
    // identity churn, even though cols/rows/used/total are numerically
    // identical on most frames. That cross-component update cascade,
    // repeated at rAF rate, was enough to trip React's dev-mode "Maximum
    // update depth exceeded" safety warning in bursts (observed at the
    // moment video/camera playback starts). Comparing by value keeps the
    // meta panel live while collapsing the redundant updates.
    setResult((prev) => (sameResult(prev, r) ? prev : r));
    // `tick` is intentionally in the deps with no use in the body: it's a
    // pure invalidation signal bumped every animation frame while a video or
    // camera source is playing, forcing this effect to re-run and re-render
    // the (mutating) video/camera frame even though `source` itself is the
    // same object reference every time (HTMLVideoElement doesn't change
    // identity as it plays, so React would otherwise bail out via Object.is).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvasRef, source, state, tick]);

  return result;
}
