// MP4 export via WebCodecs + mp4-muxer. Single-pass pipeline: the shared
// capture loop (lib/export/capture.ts) seeks/renders each frame, and each
// rendered canvas is wrapped in a VideoFrame and fed straight to a hardware
// H.264 VideoEncoder whose chunks stream into mp4-muxer. No palette
// quantization — MP4 keeps the full-color render. Silent (video-only).

import { Muxer, ArrayBufferTarget } from "mp4-muxer";
import { captureFrames } from "@/lib/export/capture";
import type { MosaicState } from "@/lib/engine/types";

export interface Mp4Options {
  inSec: number;
  outSec: number;
  fps: 15 | 24 | 30;
}

export const MP4_MAX_SPAN = 30;

export const MP4_UNSUPPORTED_MESSAGE =
  "MP4 export needs a newer browser (Chrome/Edge, Safari 16.4+, Firefox 130+)";

/** WebCodecs H.264 encoding available? (Chrome/Edge, Safari 16.4+, Fx 130+) */
export function isMp4Supported(): boolean {
  return (
    typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined"
  );
}

/** H.264 requires even frame dimensions; round odd ones up. */
export function evenDims(
  width: number,
  height: number
): { width: number; height: number } {
  return { width: width + (width % 2), height: height + (height % 2) };
}

/** Resolution/fps-scaled bitrate, clamped to [1, 12] Mbps. */
export function bitrateFor(
  width: number,
  height: number,
  fps: number
): number {
  return Math.round(
    Math.min(12_000_000, Math.max(1_000_000, width * height * fps * 0.15))
  );
}

// High → Main → Constrained Baseline; first one the UA's encoder accepts.
const CODEC_CANDIDATES = ["avc1.640028", "avc1.4d0028", "avc1.42001f"];

// Above this many queued frames, wait for a 'dequeue' before capturing more
// so a long clip doesn't pile raw frames up in memory.
const MAX_ENCODE_QUEUE = 4;

/**
 * Capture the trimmed span of `video` through the mosaic engine and encode
 * it as a silent H.264 MP4. Progress is frames-submitted/total (0..1) —
 * capture and encode are interleaved, so there is no separate encode phase.
 *
 * The encoder/muxer are initialized lazily on the first frame because the
 * output dimensions (cols*cell × rows*cell) are only known once the mosaic
 * has rendered. Real encoding is not exercisable in jsdom (no WebCodecs) —
 * verified in a browser smoke test, like the GIF worker pipeline.
 */
export async function exportMp4(
  video: HTMLVideoElement,
  state: MosaicState,
  opts: Mp4Options,
  onProgress: (p: number) => void
): Promise<Blob> {
  if (!isMp4Supported()) throw new Error(MP4_UNSUPPORTED_MESSAGE);

  let muxer: Muxer<ArrayBufferTarget> | null = null;
  let encoder: VideoEncoder | null = null;
  let encoderError: Error | null = null;
  let pad: HTMLCanvasElement | null = null;
  let padCtx: CanvasRenderingContext2D | null = null;
  const frameUs = Math.round(1_000_000 / opts.fps);

  const init = async (srcW: number, srcH: number) => {
    const { width, height } = evenDims(srcW, srcH);
    const base: Omit<VideoEncoderConfig, "codec"> = {
      width,
      height,
      bitrate: bitrateFor(width, height, opts.fps),
      framerate: opts.fps,
    };
    let codec: string | null = null;
    for (const candidate of CODEC_CANDIDATES) {
      const res = await VideoEncoder.isConfigSupported({
        ...base,
        codec: candidate,
      });
      if (res.supported) {
        codec = candidate;
        break;
      }
    }
    if (!codec) throw new Error(MP4_UNSUPPORTED_MESSAGE);

    muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: { codec: "avc", width, height },
      fastStart: "in-memory",
    });
    encoder = new VideoEncoder({
      output: (chunk, meta) => muxer!.addVideoChunk(chunk, meta),
      error: (e) => {
        encoderError = e instanceof Error ? e : new Error(String(e));
      },
    });
    encoder.configure({ ...base, codec });

    if (width !== srcW || height !== srcH) {
      pad = document.createElement("canvas");
      pad.width = width;
      pad.height = height;
      padCtx = pad.getContext("2d")!;
    }
  };

  await captureFrames(
    video,
    state,
    {
      inSec: opts.inSec,
      outSec: opts.outSec,
      fps: opts.fps,
      maxSpan: MP4_MAX_SPAN,
    },
    async (canvas, index, count) => {
      if (!encoder) await init(canvas.width, canvas.height);
      if (encoderError) throw encoderError;

      let source: CanvasImageSource = canvas;
      if (pad && padCtx) {
        // Odd source dimensions: draw onto the even-sized canvas over the
        // mode background so the 1px pad strip isn't transparent.
        padCtx.fillStyle = state.mode === "white" ? "#FFFFFF" : "#000000";
        padCtx.fillRect(0, 0, pad.width, pad.height);
        padCtx.drawImage(canvas, 0, 0);
        source = pad;
      }

      const frame = new VideoFrame(source, {
        timestamp: index * frameUs,
        duration: frameUs,
      });
      encoder!.encode(frame, { keyFrame: index % (opts.fps * 2) === 0 });
      frame.close();

      if (encoder!.encodeQueueSize > MAX_ENCODE_QUEUE) {
        await new Promise<void>((resolve) =>
          encoder!.addEventListener("dequeue", () => resolve(), { once: true })
        );
      }

      onProgress((index + 1) / count);
    }
  );

  if (!encoder || !muxer) throw new Error("MP4 export captured no frames");
  if (encoderError) throw encoderError;
  await (encoder as VideoEncoder).flush();
  if (encoderError) throw encoderError;

  (muxer as Muxer<ArrayBufferTarget>).finalize();
  const target = (muxer as Muxer<ArrayBufferTarget>).target as ArrayBufferTarget;
  return new Blob([target.buffer], { type: "video/mp4" });
}
