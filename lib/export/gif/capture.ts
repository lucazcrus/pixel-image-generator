// GIF-specific frame capture: drives the shared capture loop
// (lib/export/capture.ts) with the 5-second GIF cap, extracting each frame
// as ImageData quantized to the fixed palette. Public API is unchanged from
// when this module owned the seek loop itself.

import {
  captureFrames,
  clampSpan as clampSpanShared,
} from "@/lib/export/capture";
import { quantizeToPalette } from "./quantize";
import type { MosaicState } from "@/lib/engine/types";

export interface GifOptions {
  inSec: number;
  outSec: number;
  fps: 8 | 10 | 12;
}

export const GIF_MAX_SPAN = 5;

/**
 * Enforce the 5-second GIF cap on the capture span: outSec is clamped to
 * at most inSec + 5. inSec is passed through unchanged.
 */
export function clampSpan(
  inSec: number,
  outSec: number
): { inSec: number; outSec: number } {
  return clampSpanShared(inSec, outSec, GIF_MAX_SPAN);
}

/**
 * Seek `video` through the capture span, rendering each frame via the
 * shared capture loop, quantizing the result to the fixed palette, and
 * invoking `onFrame` per frame.
 *
 * Not exercised in jsdom (no real HTMLVideoElement/canvas backend) —
 * verified end-to-end in the browser smoke test.
 */
export async function captureVideoFrames(
  video: HTMLVideoElement,
  state: MosaicState,
  opts: GifOptions,
  onFrame: (img: ImageData, index: number, count: number) => void
): Promise<{ width: number; height: number; delayMs: number }> {
  return captureFrames(
    video,
    state,
    {
      inSec: opts.inSec,
      outSec: opts.outSec,
      fps: opts.fps,
      maxSpan: GIF_MAX_SPAN,
    },
    (canvas, index, count) => {
      const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
      const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
      quantizeToPalette(img, state.mode);
      onFrame(img, index, count);
    }
  );
}
