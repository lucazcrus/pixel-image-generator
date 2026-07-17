// GIF encoding via gif.js running in a Web Worker. Frames are already
// quantized to the fixed mosaic palette (Task 11), so gif.js just needs to
// LZW-pack them — quality:1 skips its own (redundant) color reduction pass.

import GIF from "gif.js";
import type { Mode } from "@/lib/engine/types";

export interface GifFrame {
  img: ImageData;
  delayMs: number;
}

export interface GifSize {
  width: number;
  height: number;
}

/**
 * Encode a sequence of pre-quantized frames into an animated GIF Blob.
 *
 * Not exercised against a real gif.js worker in jsdom (no browser Worker
 * backend) — verified end-to-end in the Task 13 browser smoke test.
 */
export async function encodeGif(
  frames: GifFrame[],
  size: GifSize,
  mode: Mode,
  onProgress: (p: number) => void
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    const gif = new GIF({
      workers: 2,
      quality: 1,
      workerScript: "/gif.worker.js",
      width: size.width,
      height: size.height,
      background: mode === "white" ? "#FFFFFF" : "#000000",
      transparent: null,
    });

    // gif.js does NOT reliably emit an "error" event — it never wires
    // worker.onerror, so a worker script failure (e.g. /gif.worker.js
    // 404) or an in-worker throw leaves this Promise pending forever.
    // The watchdog below is the real safety net: it's armed once render()
    // starts, reset on every "progress" tick (proof the worker is alive),
    // and cleared on "finished". If no progress arrives within the
    // window, we assume the worker is dead and reject. "abort" is also
    // handled defensively, and "error" is kept in case a fork emits it —
    // both are harmless no-ops on the stock library.
    const WATCHDOG_MS = 30000;
    let watchdog: ReturnType<typeof setTimeout> | null = null;

    const clearWatchdog = () => {
      if (watchdog !== null) {
        clearTimeout(watchdog);
        watchdog = null;
      }
    };

    const armWatchdog = () => {
      clearWatchdog();
      watchdog = setTimeout(() => {
        reject(
          new Error(
            "GIF encoding timed out — the worker may have failed to load"
          )
        );
      }, WATCHDOG_MS);
    };

    gif.on("progress", (p: number) => {
      armWatchdog();
      onProgress(p);
    });
    gif.on("finished", (blob: Blob) => {
      clearWatchdog();
      resolve(blob);
    });
    gif.on("abort", () => {
      clearWatchdog();
      reject(new Error("GIF encoding aborted"));
    });
    gif.on("error", (err: unknown) => {
      clearWatchdog();
      reject(err);
    });

    for (const frame of frames) {
      gif.addFrame(frame.img, { delay: frame.delayMs, copy: true });
    }

    armWatchdog();
    gif.render();
  });
}
