// VideoPanel: trim In/Out, format toggle (GIF | MP4), fps, play/pause,
// trim-window preview looping, and both export pipelines. Mounted by Stage
// only when sourceKind==="video" and a video is loaded. Uses the same
// .grp/.ctl/.row/.val/.seg/.btn/.btns classes as the control rail so it
// matches visually.
//
// Preview looping: a `timeupdate` listener wraps playback inside the trim
// window (In/Out), so what the user previews on the mosaic canvas is
// exactly the span that will be exported. Dragging the In/Out sliders seeks
// the video immediately for visual feedback. Both are disabled while an
// export is in flight (`busy`) so they don't fight the capture loop's own
// seeks.
//
// Formats: GIF keeps the original pipeline — captureVideoFrames (quantized
// ImageData, 0..50% progress) then encodeGif in a Web Worker (50..100%).
// MP4 is single-pass — exportMp4 interleaves capture and WebCodecs H.264
// encoding, reporting 0..1 progress directly. Each format carries its own
// span cap and fps options (GIF: 5s, 8/10/12; MP4: 30s, 15/24/30), and the
// trim window is re-clamped when the format switches.

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MosaicState } from "@/lib/engine/types";
import { clampSpan } from "@/lib/export/capture";
import { captureVideoFrames, GifOptions } from "@/lib/export/gif/capture";
import { encodeGif, GifFrame } from "@/lib/export/gif/encode";
import {
  exportMp4,
  isMp4Supported,
  Mp4Options,
  MP4_MAX_SPAN,
  MP4_UNSUPPORTED_MESSAGE,
} from "@/lib/export/mp4/encode";

export interface VideoPanelProps {
  video: HTMLVideoElement;
  state: MosaicState;
}

type ExportFormat = "gif" | "mp4";

const FORMATS: Record<
  ExportFormat,
  { label: string; maxSpan: number; fpsOptions: number[]; defaultFps: number }
> = {
  gif: { label: "GIF", maxSpan: 5, fpsOptions: [8, 10, 12], defaultFps: 10 },
  mp4: {
    label: "MP4",
    maxSpan: MP4_MAX_SPAN,
    fpsOptions: [15, 24, 30],
    defaultFps: 24,
  },
};

const WRAP_EPSILON = 0.02;

function downloadBlob(blob: Blob, filename: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function VideoPanel({ video, state }: VideoPanelProps) {
  const duration = Number.isFinite(video.duration) ? video.duration : 0;

  const [format, setFormat] = useState<ExportFormat>("gif");
  const cfg = FORMATS[format];

  const [inSec, setInSec] = useState(0);
  const [outSec, setOutSec] = useState(
    Math.min(duration, FORMATS.gif.maxSpan) || FORMATS.gif.maxSpan
  );
  const [fps, setFps] = useState<number>(FORMATS.gif.defaultFps);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [capped, setCapped] = useState(false);
  const [playing, setPlaying] = useState(!video.paused);

  // Mirrors `busy` into a ref so the timeupdate handler (a stable listener
  // registered once) can read the latest value without needing to be
  // re-subscribed on every busy change — re-subscribing would risk a race
  // with the capture loop's own seeks, which fire numerous 'seeked' events
  // during export.
  const busyRef = useRef(busy);
  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  // Keep the trim window in a ref too, for the same reason: the timeupdate
  // listener is registered once and must always see the current window.
  const trimRef = useRef({ inSec, outSec });
  useEffect(() => {
    trimRef.current = { inSec, outSec };
  }, [inSec, outSec]);

  // Loop playback within the trim window: once past Out (or before In),
  // seek back to In. Guarded by busyRef so this never interferes with
  // the capture loop's own seeks during export.
  useEffect(() => {
    const onTimeUpdate = () => {
      if (busyRef.current) return;
      const { inSec: curIn, outSec: curOut } = trimRef.current;
      if (
        video.currentTime >= curOut ||
        video.currentTime < curIn - WRAP_EPSILON
      ) {
        video.currentTime = curIn;
      }
    };
    video.addEventListener("timeupdate", onTimeUpdate);
    return () => video.removeEventListener("timeupdate", onTimeUpdate);
  }, [video]);

  // Track play/pause state for the toggle button label.
  useEffect(() => {
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    video.addEventListener("play", onPlay);
    video.addEventListener("pause", onPause);
    return () => {
      video.removeEventListener("play", onPlay);
      video.removeEventListener("pause", onPause);
    };
  }, [video]);

  const togglePlay = useCallback(() => {
    if (video.paused) video.play().catch(() => {});
    else video.pause();
  }, [video]);

  const handleFormatChange = useCallback(
    (next: ExportFormat) => {
      if (next === format) return;
      const nextCfg = FORMATS[next];
      setFormat(next);
      setFps(nextCfg.defaultFps);
      // Re-clamp the trim window against the new cap so the preview loop
      // and the export span always agree with the visible limits.
      setOutSec(clampSpan(inSec, outSec, nextCfg.maxSpan).outSec);
      setCapped(false);
      setError(null);
    },
    [format, inSec, outSec]
  );

  const handleInChange = useCallback(
    (v: number) => {
      const nextIn = Math.min(v, outSec);
      const { outSec: nextOut } = clampSpan(nextIn, outSec, cfg.maxSpan);
      setCapped(outSec - nextIn > cfg.maxSpan);
      setInSec(nextIn);
      setOutSec(nextOut);
      // Immediate visual feedback: seek to the new In point.
      video.currentTime = nextIn;
    },
    [outSec, video, cfg.maxSpan]
  );

  const handleOutChange = useCallback(
    (v: number) => {
      const nextOut = Math.max(v, inSec);
      const { outSec: clampedOut } = clampSpan(inSec, nextOut, cfg.maxSpan);
      setCapped(nextOut - inSec > cfg.maxSpan);
      setOutSec(clampedOut);
      // If the current position is now past the new Out, clamp-seek back
      // into the window so the preview doesn't sit outside the trim span.
      if (video.currentTime > clampedOut) video.currentTime = inSec;
    },
    [inSec, video, cfg.maxSpan]
  );

  const onExport = useCallback(async () => {
    // Refuse MP4 before touching playback: on browsers without WebCodecs
    // the export can never start, so leave the preview running.
    if (format === "mp4" && !isMp4Supported()) {
      setError(MP4_UNSUPPORTED_MESSAGE);
      return;
    }

    // Freeze the preview during capture: pause() stops the rAF-driven live
    // render (via Stage's onpause -> videoPlaying=false) and, combined with
    // busyRef, keeps the timeupdate trim-wrap listener from fighting the
    // capture loop's own seeks.
    video.pause();
    setBusy(true);
    setError(null);
    setProgress(0);
    try {
      if (format === "gif") {
        const collected: { img: ImageData }[] = [];
        const dims = await captureVideoFrames(
          video,
          state,
          { inSec, outSec, fps: fps as GifOptions["fps"] },
          (img, index, count) => {
            collected.push({ img });
            setProgress(((index + 1) / count) * 50);
          }
        );

        const frames: GifFrame[] = collected.map((f) => ({
          img: f.img,
          delayMs: dims.delayMs,
        }));

        const blob = await encodeGif(
          frames,
          { width: dims.width, height: dims.height },
          state.mode,
          (p) => setProgress(50 + p * 50)
        );
        downloadBlob(blob, "pixel-image-generator.gif");
      } else {
        const blob = await exportMp4(
          video,
          state,
          { inSec, outSec, fps: fps as Mp4Options["fps"] },
          (p) => setProgress(p * 100)
        );
        downloadBlob(blob, "pixel-image-generator.mp4");
      }
      setProgress(100);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `${cfg.label} export failed`
      );
    } finally {
      setBusy(false);
      // Resume preview playback from the trim In point, success or failure.
      video.currentTime = inSec;
      video.play().catch(() => {});
    }
  }, [video, state, inSec, outSec, fps, format, cfg.label]);

  return (
    <div className="grp">
      <div className="lbl">Video → Export</div>

      <div className="seg" role="group" aria-label="Export format">
        {(Object.keys(FORMATS) as ExportFormat[]).map((key) => (
          <button
            key={key}
            type="button"
            aria-pressed={format === key}
            disabled={busy}
            onClick={() => handleFormatChange(key)}
          >
            {FORMATS[key].label}
          </button>
        ))}
      </div>

      <div className="btns">
        <button
          type="button"
          className="btn"
          disabled={busy}
          onClick={togglePlay}
        >
          {playing ? "Pause" : "Play"}
        </button>
      </div>

      <div className="ctl">
        <div className="row">
          <span>Trim In</span>
          <span className="val">{inSec.toFixed(2)}s</span>
        </div>
        <input
          type="range"
          min={0}
          max={duration || cfg.maxSpan}
          step={0.01}
          value={inSec}
          disabled={busy}
          onChange={(e) => handleInChange(parseFloat(e.target.value))}
        />
      </div>

      <div className="ctl">
        <div className="row">
          <span>Trim Out</span>
          <span className="val">{outSec.toFixed(2)}s</span>
        </div>
        <input
          type="range"
          min={0}
          max={duration || cfg.maxSpan}
          step={0.01}
          value={outSec}
          disabled={busy}
          onChange={(e) => handleOutChange(parseFloat(e.target.value))}
        />
      </div>

      {capped && (
        <div className="suggest">
          Max {cfg.maxSpan}s per {cfg.label}
        </div>
      )}

      <div className="seg" role="group" aria-label="Frames per second">
        {cfg.fpsOptions.map((opt) => (
          <button
            key={opt}
            type="button"
            aria-pressed={fps === opt}
            disabled={busy}
            onClick={() => setFps(opt)}
          >
            {opt}
          </button>
        ))}
      </div>

      <div className="btns">
        <button
          type="button"
          className="btn primary"
          disabled={busy}
          onClick={onExport}
        >
          {busy ? "Exporting…" : `Export ${cfg.label}`}
        </button>
      </div>

      <div
        className="progress"
        role="progressbar"
        aria-valuenow={Math.round(progress)}
        aria-valuemin={0}
        aria-valuemax={100}
        style={{
          height: 4,
          background: "var(--line)",
          borderRadius: 2,
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${progress}%`,
            height: "100%",
            background: "var(--orange)",
            transition: "width .1s linear",
          }}
        />
      </div>

      {error && <div className="suggest">{error}</div>}
    </div>
  );
}
