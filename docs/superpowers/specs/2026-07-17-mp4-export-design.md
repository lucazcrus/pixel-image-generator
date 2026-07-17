# MP4 Export for Video Sources — Design

Date: 2026-07-17
Status: Approved

## Goal

Add MP4 (.mp4) export alongside the existing animated-GIF export for video
sources. MP4 gets its own, more generous limits (30-second cap, 15/24/30 FPS)
because H.264 compresses far better than GIF. Output is silent (video-only).
Camera mode is out of scope — it keeps PNG/SVG snapshots only.

## Decisions

| Question | Decision |
| --- | --- |
| Limits | MP4-specific: 30s cap, 15/24/30 FPS (default 24). GIF unchanged (5s, 8/10/12). |
| Audio | Silent. No audio extraction or muxing. |
| Scope | Video source only. No camera recording. |
| Encoder | WebCodecs `VideoEncoder` (H.264) + `mp4-muxer` library. |

## UX — VideoPanel

The "Video → GIF" panel becomes **"Video → Export"** with a format toggle
segment (**GIF | MP4**) using the existing `.seg` style. Play/Pause, Trim
In/Out sliders, FPS segment, Export button, progress bar, and error slot all
stay in place; the FPS options, trim cap, hint text, button label, and
download filename switch with the selected format:

- **GIF** (behavior unchanged): 5s cap, 8/10/12 FPS, quantize + gif.js
  worker pipeline, `pixel-image-generator.gif`, "Max 5s per GIF".
- **MP4**: 30s cap, 15/24/30 FPS (default 24), full-color frames (no
  quantization), `pixel-image-generator.mp4`, "Max 30s per MP4".

Switching format re-clamps the trim window against the new cap. Trim
sliders, FPS segment, and format toggle are disabled while an export is in
flight (`busy`), as today. Preview trim-loop behavior is unchanged.

## Architecture

### Shared capture loop — `lib/export/capture.ts` (refactor)

Extract the seek-and-render loop from `lib/export/gif/capture.ts` into:

```ts
export interface CaptureOptions {
  inSec: number;
  outSec: number;
  fps: number;
  maxSpan: number; // 5 for GIF, 30 for MP4
}

export function clampSpan(inSec: number, outSec: number, maxSpan: number):
  { inSec: number; outSec: number };

export async function captureFrames(
  video: HTMLVideoElement,
  state: MosaicState,
  opts: CaptureOptions,
  onFrame: (canvas: HTMLCanvasElement, index: number, count: number) => void | Promise<void>
): Promise<{ width: number; height: number; delayMs: number }>;
```

`onFrame` receives the rendered offscreen canvas (not ImageData), so each
consumer decides its own extraction:

- **GIF** (`lib/export/gif/capture.ts` becomes a thin wrapper): does
  `getImageData` + `quantizeToPalette` in its `onFrame`, preserving its
  current public API for VideoPanel and tests.
- **MP4**: wraps the canvas in a `VideoFrame` directly — no pixel copy, no
  quantization.

`onFrame` may be async; the loop awaits it so the MP4 path can apply
encoder backpressure (see below).

### MP4 encoder — `lib/export/mp4/encode.ts` (new)

```ts
export function isMp4Supported(): boolean; // typeof VideoEncoder !== "undefined"

export interface Mp4Options {
  inSec: number;
  outSec: number;
  fps: 15 | 24 | 30;
}

export async function exportMp4(
  video: HTMLVideoElement,
  state: MosaicState,
  opts: Mp4Options,
  onProgress: (p: number) => void // 0..1
): Promise<Blob>; // type "video/mp4"
```

Single-pass pipeline: `captureFrames` drives capture; each frame is fed to a
`VideoEncoder` whose chunks stream into `mp4-muxer` (`Muxer` +
`ArrayBufferTarget`, codec `avc`, `fastStart: "in-memory"` — fine at these
sizes). After the last frame: `encoder.flush()`, `muxer.finalize()`, return
`new Blob([target.buffer], { type: "video/mp4" })`.

Details owned by this module:

- **Codec probing**: try a short list of AVC codec strings (e.g.
  `avc1.640028`, `avc1.4d0028`, `avc1.42001f`) via
  `VideoEncoder.isConfigSupported`; use the first supported. If none pass,
  reject with the unsupported-browser message.
- **Even dimensions**: H.264 requires even width/height. If the mosaic
  canvas has an odd dimension (cols/rows × cell can be anything), draw it
  onto an even-sized canvas (round up, background-filled per `state.mode`)
  before constructing the `VideoFrame`.
- **Bitrate**: `clamp(width * height * fps * 0.15, 1_000_000, 12_000_000)`
  bits/s.
- **Timestamps**: `timestamp = index * (1_000_000 / fps)` microseconds;
  `duration = 1_000_000 / fps`.
- **Backpressure**: if `encoder.encodeQueueSize` exceeds a small threshold,
  await a `dequeue` event before continuing — keeps memory flat on long
  clips. Keyframe every 2 seconds (`keyFrame: index % (fps * 2) === 0`).
- **Progress**: frames submitted / total, reported 0..1 (no separate encode
  phase — capture and encode are interleaved).

### VideoPanel changes

- New `format` state (`"gif" | "mp4"`), default `"gif"`; per-format
  constants `{ maxSpan, fpsOptions, defaultFps }`.
- `onExport` branches: GIF path is exactly today's flow; MP4 path calls
  `exportMp4` and maps its 0..1 progress to the bar. Both share the
  pause/resume-preview and error-display logic.
- If `!isMp4Supported()` and MP4 is selected, clicking Export shows
  "MP4 export needs a newer browser (Chrome/Edge, Safari 16.4+, Firefox
  130+)" in the error slot. The toggle itself stays enabled so the message
  can explain why.

## Error handling

- Unsupported browser → error message above; nothing downloaded.
- Encoder/muxer errors reject `exportMp4`; VideoPanel surfaces
  `err.message` in the existing error slot.
- Success or failure, preview playback resumes from Trim In (same
  `finally` block as GIF).
- No watchdog needed: unlike gif.js, `VideoEncoder` reports errors via its
  error callback, which rejects the promise directly.

## Dependencies

- `mp4-muxer` (runtime) — small, zero-dependency, MIT.

## Testing

- **Vitest (jsdom)**:
  - `clampSpan` with variable `maxSpan` (existing GIF tests updated to pass 5).
  - Even-dimension and bitrate helpers (pure functions, exported for test).
  - `isMp4Supported` under jsdom (no `VideoEncoder` → false).
  - VideoPanel: format toggle swaps FPS options/caps/labels; trim re-clamps
    on format switch; Export invokes the right pipeline (mocked); error
    shown when unsupported.
  - GIF regression: existing capture/encode/quantize/panel tests still pass
    against the refactored capture module.
- **Browser smoke test** (manual, like the GIF worker pipeline): real
  encode in Chrome — trim a clip, export MP4, verify playback, duration,
  FPS, and dimensions.
