// Shared frame-capture loop for animated exports (GIF, MP4): seeks a video
// to each timestamp within a clamped span and renders it through the mosaic
// engine onto a single reused offscreen canvas. Consumers extract pixels in
// their own onFrame (GIF: getImageData + palette quantize; MP4: VideoFrame).

import { renderMosaic } from "@/lib/engine/render";
import type { MosaicState } from "@/lib/engine/types";

export interface CaptureOptions {
  inSec: number;
  outSec: number;
  fps: number;
  maxSpan: number;
}

/**
 * Enforce the span cap: outSec is clamped to at most inSec + maxSpan.
 * inSec is passed through unchanged.
 */
export function clampSpan(
  inSec: number,
  outSec: number,
  maxSpan: number
): { inSec: number; outSec: number } {
  return { inSec, outSec: Math.min(outSec, inSec + maxSpan) };
}

/**
 * Seek `video` through the capture span, rendering each frame via
 * `renderMosaic` onto a single reused offscreen canvas and invoking
 * `onFrame` with that canvas per frame. `onFrame` may be async; the loop
 * awaits it, which lets the MP4 encoder apply backpressure.
 *
 * Not exercised in jsdom (no real HTMLVideoElement/canvas backend) —
 * verified end-to-end in browser smoke tests.
 */
export async function captureFrames(
  video: HTMLVideoElement,
  state: MosaicState,
  opts: CaptureOptions,
  onFrame: (
    canvas: HTMLCanvasElement,
    index: number,
    count: number
  ) => void | Promise<void>
): Promise<{ width: number; height: number; delayMs: number }> {
  const { inSec, outSec } = clampSpan(opts.inSec, opts.outSec, opts.maxSpan);
  const count = Math.max(1, Math.ceil((outSec - inSec) * opts.fps));

  const off = document.createElement("canvas");
  const octx = off.getContext("2d", { willReadFrequently: true })!;

  const seek = (t: number) =>
    new Promise<void>((resolve) => {
      const onSeeked = () => {
        video.removeEventListener("seeked", onSeeked);
        resolve();
      };
      // Listener must be attached before setting currentTime: the browser
      // can fire 'seeked' synchronously/immediately for a no-op or
      // already-buffered seek, so adding the listener after the assignment
      // risks missing the event and hanging the await forever.
      video.addEventListener("seeked", onSeeked);
      video.currentTime = t;
    });

  const dims = { width: 0, height: 0, delayMs: Math.round(1000 / opts.fps) };

  for (let i = 0; i < count; i++) {
    await seek(inSec + i / opts.fps);
    renderMosaic(octx, video, state); // sizes off-canvas to cols*cell × rows*cell
    dims.width = off.width;
    dims.height = off.height;
    await onFrame(off, i, count);
  }

  return dims;
}
