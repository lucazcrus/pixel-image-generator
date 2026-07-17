// VideoPanel: trim In/Out, fps, play/pause, trim-window preview looping, and
// the full video→GIF export pipeline. Mounted by Stage only when
// sourceKind==="video" and a video is loaded (Task 13). Uses the same
// .grp/.ctl/.row/.val/.seg/.btn/.btns classes as the control rail so it
// matches visually.
//
// Preview looping: a `timeupdate` listener wraps playback inside the trim
// window (In/Out), so what the user previews on the mosaic canvas is
// exactly the span that will be exported. Dragging the In/Out sliders seeks
// the video immediately for visual feedback. Both are disabled while an
// export is in flight (`busy`) so they don't fight captureVideoFrames' own
// seeks.
//
// Export flow: captureVideoFrames (lib/export/gif/capture.ts) seeks the
// video across the trimmed span and renders+quantizes each frame — mapped
// to 0..50% progress via (index/count). Then encodeGif (lib/export/gif/
// encode.ts) LZW-packs the frames in a Web Worker — mapped to 50..100% via
// its own 0..1 progress callback. The resulting Blob is downloaded as
// glyph-mosaic.gif. The live preview is paused for the duration of the
// export and resumed (from inSec) afterward, success or failure.

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MosaicState } from "@/lib/engine/types";
import {
  captureVideoFrames,
  clampSpan,
  GifOptions,
} from "@/lib/export/gif/capture";
import { encodeGif, GifFrame } from "@/lib/export/gif/encode";

export interface VideoPanelProps {
  video: HTMLVideoElement;
  state: MosaicState;
}

const FPS_OPTIONS: GifOptions["fps"][] = [8, 10, 12];
const MAX_SPAN = 5;
const WRAP_EPSILON = 0.02;

export function VideoPanel({ video, state }: VideoPanelProps) {
  const duration = Number.isFinite(video.duration) ? video.duration : 0;

  const [inSec, setInSec] = useState(0);
  const [outSec, setOutSec] = useState(Math.min(duration, MAX_SPAN) || MAX_SPAN);
  const [fps, setFps] = useState<GifOptions["fps"]>(10);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [capped, setCapped] = useState(false);
  const [playing, setPlaying] = useState(!video.paused);

  // Mirrors `busy` into a ref so the timeupdate handler (a stable listener
  // registered once) can read the latest value without needing to be
  // re-subscribed on every busy change — re-subscribing would risk a race
  // with captureVideoFrames' own seeks, which fire numerous 'seeked' events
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
  // captureVideoFrames' own seeks during export.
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

  const handleInChange = useCallback(
    (v: number) => {
      const nextIn = Math.min(v, outSec);
      const { outSec: nextOut } = clampSpan(nextIn, outSec);
      setCapped(outSec - nextIn > MAX_SPAN);
      setInSec(nextIn);
      setOutSec(nextOut);
      // Immediate visual feedback: seek to the new In point.
      video.currentTime = nextIn;
    },
    [outSec, video]
  );

  const handleOutChange = useCallback(
    (v: number) => {
      const nextOut = Math.max(v, inSec);
      const { outSec: clampedOut } = clampSpan(inSec, nextOut);
      setCapped(nextOut - inSec > MAX_SPAN);
      setOutSec(clampedOut);
      // If the current position is now past the new Out, clamp-seek back
      // into the window so the preview doesn't sit outside the trim span.
      if (video.currentTime > clampedOut) video.currentTime = inSec;
    },
    [inSec, video]
  );

  const onExport = useCallback(async () => {
    // Freeze the preview during capture: pause() stops the rAF-driven live
    // render (via Stage's onpause -> videoPlaying=false) and, combined with
    // busyRef, keeps the timeupdate trim-wrap listener from fighting
    // captureVideoFrames' own seeks.
    video.pause();
    setBusy(true);
    setError(null);
    setProgress(0);
    try {
      const collected: { img: ImageData }[] = [];
      const dims = await captureVideoFrames(
        video,
        state,
        { inSec, outSec, fps },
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

      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "pixel-image-generator.gif";
      a.click();
      URL.revokeObjectURL(a.href);
      setProgress(100);
    } catch (err) {
      setError(err instanceof Error ? err.message : "GIF export failed");
    } finally {
      setBusy(false);
      // Resume preview playback from the trim In point, success or failure.
      video.currentTime = inSec;
      video.play().catch(() => {});
    }
  }, [video, state, inSec, outSec, fps]);

  return (
    <div className="grp">
      <div className="lbl">Video → GIF</div>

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
          max={duration || MAX_SPAN}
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
          max={duration || MAX_SPAN}
          step={0.01}
          value={outSec}
          disabled={busy}
          onChange={(e) => handleOutChange(parseFloat(e.target.value))}
        />
      </div>

      {capped && <div className="suggest">Max 5s per GIF</div>}

      <div className="seg" role="group" aria-label="Frames per second">
        {FPS_OPTIONS.map((opt) => (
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
          {busy ? "Exporting…" : "Export GIF"}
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
