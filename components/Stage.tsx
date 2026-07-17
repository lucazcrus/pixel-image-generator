// Stage: visible canvas, drag&drop, Image|Video|Camera source switch, PNG
// export, and the alpha-based preset suggestion. Ported from the `<section
// class="stage">` markup (glyph-mosaic_20.html ~lines 224-230), `loadFile`/
// `dropMsg`/`suggestFromImage` (~lines 477-515), the drag&drop listeners
// (~lines 523-526), and the PNG export handler (~lines 597-604).
//
// Video mode is new in v0.2 (not present in v0.1): a hidden <video> element
// (muted, playsInline, preload="auto") is loaded the same way an <img> is in
// v0.1 (via a FileReader data URL), and its current frame is fed to
// useRenderLoop as the render source, re-rendering on every animation frame
// while the video plays.
//
// Camera mode (v0.2 follow-up) reuses the same hidden <video> element with
// `srcObject` set to a getUserMedia MediaStream instead of a file-derived
// data URL, and drives the same frameTick rAF loop continuously since a
// live camera feed is always "playing".

"use client";

import {
  ChangeEvent,
  DragEvent,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { MosaicState, RenderResult } from "@/lib/engine/types";
import { PresetName } from "@/hooks/useMosaicState";
import { useRenderLoop } from "@/hooks/useRenderLoop";
import { VideoPanel } from "@/components/VideoPanel";

export type SourceKind = "image" | "video" | "camera";

export interface StageProps {
  state: MosaicState;
  setSource: (source: CanvasImageSource | null) => void;
  onResult: (result: RenderResult | null) => void;
  sourceKind: SourceKind;
  setSourceKind: (kind: SourceKind) => void;
  // Called whenever a new image/video loads with the alpha-fraction preset
  // suggestion (or null on decode failure). page.tsx forwards this straight
  // to ControlRail's suggestedPreset/suggestText props so the matching
  // preset button gets the `.suggested` highlight and the `.suggest` line
  // shows the hint text — mirroring v0.1's `suggestFromImage` DOM writes
  // (~line 484) without Stage needing to know about ControlRail's markup.
  onSuggestPreset?: (suggestion: { name: PresetName; text: string } | null) => void;
  // Stage owns the canvas ref, so PNG export lives here. The parent
  // (page.tsx) passes this through to ControlRail's "Export PNG" button so
  // the click can reach the canvas Stage owns.
  registerExportPng?: (fn: () => void) => void;
}

// Ported verbatim from glyph-mosaic_20.html `suggestFromImage` (~line 484):
// sample the source's alpha to guess intent: a cutout (lots of transparency)
// suits Illustration, a full-bleed photo suits Pattern.
function suggestFromSource(
  im: CanvasImageSource,
  w: number,
  h: number
): { name: PresetName; text: string } | null {
  if (!w || !h) return null;
  try {
    const n = 64;
    const t = document.createElement("canvas");
    t.width = n;
    t.height = n;
    const tc = t.getContext("2d");
    if (!tc) return null;
    tc.clearRect(0, 0, n, n);
    tc.drawImage(im, 0, 0, n, n);
    const a = tc.getImageData(0, 0, n, n).data;
    let clear = 0;
    for (let i = 3; i < a.length; i += 4) if (a[i] < 24) clear++;
    const frac = clear / (n * n);
    const name: PresetName = frac > 0.12 ? "illustration" : "pattern";
    const text =
      frac > 0.12
        ? "Looks like a cutout — try Illustration"
        : "Looks full-bleed — try Pattern";
    return { name, text };
  } catch {
    // cross-origin or decode issue: skip the hint
    return null;
  }
}

export function Stage({
  state,
  setSource,
  onResult,
  sourceKind,
  setSourceKind,
  onSuggestPreset,
  registerExportPng,
}: StageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageFileInputRef = useRef<HTMLInputElement | null>(null);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);
  // Active getUserMedia stream, kept in a ref (not state) so cleanup code —
  // including the unmount effect — always sees the latest stream without
  // needing to be re-subscribed on every render.
  const cameraStreamRef = useRef<MediaStream | null>(null);

  const [loaded, setLoaded] = useState(false);
  const [dropTitle, setDropTitle] = useState("Drop an image");
  const [dropSub, setDropSub] = useState(
    "Any photo or cutout PNG.<br>Transparency is preserved."
  );
  const [hot, setHot] = useState(false);
  const [renderSource, setRenderSource] = useState<CanvasImageSource | null>(
    null
  );
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  // Bumped each time a video finishes loading (onloadeddata). Passed to
  // VideoPanel as a `key` so it remounts on every new video load — the
  // videoRef.current element itself is reused/never remounts, so without
  // this VideoPanel's duration/inSec/outSec useState initializers would
  // keep capturing the FIRST video's duration forever.
  const [videoLoadCount, setVideoLoadCount] = useState(0);
  // Pure invalidation counter, bumped every animation frame while a video or
  // camera source is playing. renderSource stays the SAME HTMLVideoElement
  // reference across frames (React bails out on Object.is-equal state), so
  // this tick is what actually forces useRenderLoop to re-render the
  // video/camera's current (mutating) frame.
  const [frameTick, setFrameTick] = useState(0);

  const result = useRenderLoop(canvasRef, renderSource, state, frameTick);

  useEffect(() => {
    onResult(result);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  useEffect(() => {
    setSource(renderSource);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [renderSource]);

  // Ported from `dropMsg(title, sub)` (~line 477).
  const dropMsg = useCallback((title: string, sub?: string) => {
    setLoaded(false);
    setDropTitle(title);
    setDropSub(sub || "");
  }, []);

  // Drive re-render while a video is playing, or continuously while the
  // camera is active (a live stream is always "playing"): each animation
  // frame bumps frameTick so useRenderLoop re-renders the video/camera's
  // current frame even though the source reference itself never changes.
  //
  // Throttled to a ~30fps target (via rAF timestamp, not raw rAF count):
  // mosaic re-rendering (grid sampling + per-cell glyph stamping) is
  // expensive relative to a plain video frame paint, and some environments
  // dispatch requestAnimationFrame well above 60fps (measured 120fps+ in
  // headless/virtual-display Chromium). Re-rendering at that raw rate
  // pushed React state updates faster than it could commit between them,
  // which was enough to trip React's dev-mode "Maximum update depth
  // exceeded" safety warning in bursts right as playback started. 30fps is
  // visually indistinguishable for this live-filter preview and gives
  // React (and the browser paint pipeline) room to keep up.
  useEffect(() => {
    const active =
      (sourceKind === "video" && videoPlaying) ||
      (sourceKind === "camera" && cameraActive);
    if (!active) return;
    const TARGET_FRAME_MS = 1000 / 30;
    let rafId: number;
    let lastTs = 0;
    const tick = (ts: number) => {
      if (ts - lastTs >= TARGET_FRAME_MS) {
        lastTs = ts;
        setFrameTick((t) => t + 1);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [sourceKind, videoPlaying, cameraActive]);

  // Stop any active camera stream and detach it from the <video> element.
  // Called when switching away from camera mode and on unmount — never
  // leave the camera light on.
  const stopCamera = useCallback(() => {
    const stream = cameraStreamRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current = null;
    }
    const v = videoRef.current;
    if (v && v.srcObject) {
      v.srcObject = null;
    }
    setCameraActive(false);
    // Clearing srcObject drops the <video>'s videoWidth/videoHeight to 0.
    // If renderSource is still pointing at that same element (camera was
    // the active source), a stray in-flight render tick would feed those
    // zeroed dimensions into computeGrid -> NaN cols/rows -> a canvas
    // getImageData crash. Clear renderSource here so nothing re-renders
    // the now-dimensionless element; the caller (handleSetSourceKind /
    // loadVideoFile / loadImageFile) sets a fresh, correctly-sized source
    // right after.
    setRenderSource((prev) => (prev === v ? null : prev));
  }, []);

  // Stop the camera on unmount.
  useEffect(() => {
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startCamera = useCallback(async () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      // The <video> element is shared with file-video playback: make sure
      // no leftover file src is still attached before wiring the stream.
      v.removeAttribute("src");
      v.srcObject = stream;
      cameraStreamRef.current = stream;
      await v.play().catch(() => {});
      setLoaded(true);
      setCameraActive(true);
      setRenderSource(v);
    } catch {
      dropMsg("Camera unavailable", "Allow camera access in the browser and try again.");
    }
  }, [dropMsg]);

  // Ported from `loadFile(f)` for image mode (~line 499).
  const loadImageFile = useCallback(
    (f: File | null | undefined) => {
      if (!f) return;
      if (!/^image\//.test(f.type || "")) {
        dropMsg("That's not an image", "Use a PNG, JPG, or WebP.");
        return;
      }
      const reader = new FileReader();
      reader.onerror = () =>
        dropMsg(
          "Couldn't read that file",
          "It may be corrupt, or too large for this browser to hold."
        );
      reader.onload = () => {
        const im = new Image();
        im.onload = () => {
          setLoaded(true);
          setRenderSource(im);
          onSuggestPreset?.(suggestFromSource(im, im.width, im.height));
        };
        im.onerror = () =>
          dropMsg(
            "Couldn't decode that image",
            "Very large images can exceed the browser's canvas limit — try one under ~8000px on the long edge."
          );
        im.src = reader.result as string;
      };
      reader.readAsDataURL(f);
    },
    [dropMsg, onSuggestPreset]
  );

  // Analogous video loader: same FileReader/data-URL approach as v0.1's
  // loadFile, but decodes into a <video> element instead of an <img>.
  const loadVideoFile = useCallback(
    (f: File | null | undefined) => {
      if (!f) return;
      if (!/^video\//.test(f.type || "")) {
        dropMsg("That's not a video", "Use an MP4 or WebM.");
        return;
      }
      const reader = new FileReader();
      reader.onerror = () =>
        dropMsg(
          "Couldn't read that file",
          "It may be corrupt, or too large for this browser to hold."
        );
      reader.onload = () => {
        const v = videoRef.current;
        if (!v) return;
        // The <video> element is shared with camera mode: a stale
        // srcObject would otherwise take priority over `src`.
        stopCamera();
        v.loop = false; // looping is handled via the trim-window wrap in VideoPanel
        v.onerror = () =>
          dropMsg(
            "Couldn't decode that video",
            "Try a different file or format (MP4/WebM)."
          );
        v.onloadeddata = () => {
          setLoaded(true);
          setRenderSource(v);
          setVideoLoadCount((c) => c + 1);
          onSuggestPreset?.(suggestFromSource(v, v.videoWidth, v.videoHeight));
          v.play().catch(() => {});
        };
        v.onplay = () => setVideoPlaying(true);
        v.onpause = () => setVideoPlaying(false);
        v.onended = () => setVideoPlaying(false);
        v.src = reader.result as string;
      };
      reader.readAsDataURL(f);
    },
    [dropMsg, onSuggestPreset, stopCamera]
  );

  const loadFile = useCallback(
    (f: File | null | undefined) => {
      if (sourceKind === "video") loadVideoFile(f);
      else loadImageFile(f);
    },
    [sourceKind, loadImageFile, loadVideoFile]
  );

  // Wraps the parent's setSourceKind: switching source kind must stop any
  // active camera stream (never leave the camera light on when moving to
  // Image/Video), and switching TO camera auto-starts it (the click itself
  // is the required user gesture for getUserMedia).
  const handleSetSourceKind = useCallback(
    (kind: SourceKind) => {
      if (sourceKind === "camera" && kind !== "camera") {
        stopCamera();
      }
      setSourceKind(kind);
      if (kind === "camera") {
        dropMsg("Camera", "Allow access to use the live filter.");
        startCamera();
      } else if (kind === "image") {
        dropMsg("Drop an image", "Any photo or cutout PNG.<br>Transparency is preserved.");
      } else if (kind === "video") {
        dropMsg("Drop a video", "Any MP4 or WebM clip.");
      }
    },
    [sourceKind, setSourceKind, stopCamera, startCamera, dropMsg]
  );

  const handleImageInputChange = (e: ChangeEvent<HTMLInputElement>) =>
    loadFile(e.target.files?.[0]);
  const handleVideoInputChange = (e: ChangeEvent<HTMLInputElement>) =>
    loadFile(e.target.files?.[0]);

  // Ported from the drag&drop listeners (~lines 523-526).
  const onDragEnter = (e: DragEvent) => {
    e.preventDefault();
    setHot(true);
  };
  const onDragOver = (e: DragEvent) => {
    e.preventDefault();
    setHot(true);
  };
  const onDragLeave = (e: DragEvent) => {
    e.preventDefault();
    if (
      e.relatedTarget &&
      e.currentTarget.contains(e.relatedTarget as Node)
    )
      return;
    setHot(false);
  };
  const onDrop = (e: DragEvent) => {
    e.preventDefault();
    setHot(false);
    const f = e.dataTransfer.files?.[0];
    if (f) loadFile(f);
  };

  // Ported from the "save" button handler (~lines 597-604).
  const onExportPng = useCallback(() => {
    const cv = canvasRef.current;
    if (!cv || !state) return;
    cv.toBlob((b) => {
      if (!b) return;
      const a = document.createElement("a");
      a.href = URL.createObjectURL(b);
      a.download = `pixel-image-generator_on-${state.mode}_${state.res}.png`;
      a.click();
      URL.revokeObjectURL(a.href);
    }, "image/png");
  }, [state?.mode, state?.res]);

  // Hand the export function up to the parent so ControlRail's "Export PNG"
  // button (which lives outside Stage) can trigger it.
  useEffect(() => {
    registerExportPng?.(onExportPng);
  }, [registerExportPng, onExportPng]);

  return (
    <section
      className="stage"
      id="stage"
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <div id="stageInner">
        <canvas id="cv" ref={canvasRef} width={800} height={600} />
      </div>
      <video ref={videoRef} muted playsInline preload="auto" style={{ display: "none" }} />
      <div className={hot ? "drop hot" : loaded ? "drop hide" : "drop"} id="drop">
        <div className="inner">
          <b>{dropTitle}</b>
          <span dangerouslySetInnerHTML={{ __html: dropSub }} />
        </div>
      </div>
      <div className="hint">
        Palette values are placeholders — swap in exact brand hexes in the
        source.
      </div>

      <div className="source-switch">
        <div className="seg" role="group" aria-label="Source kind">
          <button
            type="button"
            aria-pressed={sourceKind === "image"}
            onClick={() => handleSetSourceKind("image")}
          >
            Image
          </button>
          <button
            type="button"
            aria-pressed={sourceKind === "video"}
            onClick={() => handleSetSourceKind("video")}
          >
            Video
          </button>
          <button
            type="button"
            aria-pressed={sourceKind === "camera"}
            onClick={() => handleSetSourceKind("camera")}
          >
            Camera
          </button>
        </div>
      </div>

      <div className="btns">
        {sourceKind === "image" ? (
          <button
            type="button"
            className="btn primary"
            onClick={() => imageFileInputRef.current?.click()}
          >
            Open image
          </button>
        ) : sourceKind === "video" ? (
          <button
            type="button"
            className="btn primary"
            onClick={() => videoFileInputRef.current?.click()}
          >
            Open video
          </button>
        ) : (
          <button
            type="button"
            className="btn primary"
            onClick={() => (cameraActive ? stopCamera() : startCamera())}
          >
            {cameraActive ? "Stop camera" : "Start camera"}
          </button>
        )}
      </div>

      {sourceKind === "image" && (
        <input
          ref={imageFileInputRef}
          type="file"
          accept="image/*"
          className="vh"
          onChange={handleImageInputChange}
        />
      )}
      {sourceKind === "video" && (
        <input
          ref={videoFileInputRef}
          type="file"
          accept="video/*"
          className="vh"
          onChange={handleVideoInputChange}
        />
      )}

      {sourceKind === "video" && loaded && videoRef.current && (
        <div className="video-panel">
          <VideoPanel
            key={videoLoadCount}
            video={videoRef.current}
            state={state}
          />
        </div>
      )}
    </section>
  );
}
