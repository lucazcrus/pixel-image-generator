// Frame capture for GIF export: seeks a video to each timestamp, renders it
// through the mosaic engine to an offscreen canvas, and quantizes each frame
// to the fixed palette. Enforces a 5-second cap on the capture span.

import { renderMosaic } from "@/lib/engine/render";
import { quantizeToPalette } from "./quantize";
import type { MosaicState } from "@/lib/engine/types";

export interface GifOptions {
  inSec: number;
  outSec: number;
  fps: 8 | 10 | 12;
}

/**
 * Enforce the 5-second cap on the capture span: outSec is clamped to at
 * most inSec + 5. inSec is passed through unchanged.
 */
export function clampSpan(
  inSec: number,
  outSec: number
): { inSec: number; outSec: number } {
  return { inSec, outSec: Math.min(outSec, inSec + 5) };
}

/**
 * Seek `video` through the capture span, rendering each frame via
 * `renderMosaic` onto a single reused offscreen canvas, quantizing the
 * result to the fixed palette, and invoking `onFrame` per frame.
 *
 * Not exercised in jsdom (no real HTMLVideoElement/canvas backend) —
 * verified end-to-end in the Task 13 browser smoke test.
 */
export async function captureVideoFrames(
  video: HTMLVideoElement,
  state: MosaicState,
  opts: GifOptions,
  onFrame: (img: ImageData, index: number, count: number) => void
): Promise<{ width: number; height: number; delayMs: number }> {
  const { inSec, outSec } = clampSpan(opts.inSec, opts.outSec);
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
    const img = octx.getImageData(0, 0, off.width, off.height);
    quantizeToPalette(img, state.mode);
    onFrame(img, i, count);
  }

  return dims;
}
