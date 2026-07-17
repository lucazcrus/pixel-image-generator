// Canvas-drawing half of the render loop. Ported from `render()` in
// glyph-mosaic_20.html (source lines ~301-467). Sizing/sampling matches
// lines 305-330; `drawMark` matches lines 422-429 exactly. The non-drawing
// decision logic (tone, distance transform, region field, fill/glyph
// selection) lives in `buildDecision` (decide.ts) so this module only turns
// that decision into pixels.

import { GLYPHS, measureGlyphs } from "./glyphs";
import { computeGrid, buildDecision } from "./decide";
import { MosaicState, RenderResult } from "./types";

let measured = false;
function ensureMeasured() {
  if (!measured) {
    measureGlyphs();
    measured = true;
  }
}

let sampler: HTMLCanvasElement | null = null;

export function renderMosaic(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  state: MosaicState
): RenderResult {
  ensureMeasured();
  const srcW = (source as any).width || (source as any).videoWidth;
  const srcH = (source as any).height || (source as any).videoHeight;
  const { cols, rows, cell } = computeGrid(srcW, srcH, state.res);

  if (!sampler) sampler = document.createElement("canvas");
  sampler.width = cols;
  sampler.height = rows;
  const sctx = sampler.getContext("2d", { willReadFrequently: true });
  // jsdom has no real 2D canvas backend unless the optional "canvas" npm
  // package is installed, so getContext("2d") returns null there (it never
  // throws — it just logs a "Not implemented" warning). In every real
  // browser this is always non-null, so this guard never engages on the
  // actual drawing path; it only lets buildDecision's grid math run under
  // jsdom with empty/zeroed pixel data instead of crashing on null derefs.
  const data = sctx
    ? (() => {
        sctx.clearRect(0, 0, cols, rows);
        sctx.drawImage(source, 0, 0, cols, rows);
        return sctx.getImageData(0, 0, cols, rows).data;
      })()
    : new Uint8ClampedArray(cols * rows * 4);

  const cv = ctx ? ctx.canvas : null;
  if (cv) {
    cv.width = cols * cell;
    cv.height = rows * cell;
    ctx.clearRect(0, 0, cv.width, cv.height);
    cv.style.background = state.mode === "white" ? "#FFFFFF" : "#000000";
  }

  const { cells, used, total } = buildDecision(state, cols, rows, data, GLYPHS.length);

  if (ctx) {
    const drawMark = (x: number, y: number, gi: number) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, cell, cell);
      ctx.clip();
      ctx.fillStyle = "#000";
      const k = (cell / 37) * state.weight;
      ctx.translate(x + cell / 2, y + cell / 2);
      ctx.scale(k, k);
      ctx.translate(-18.5, -18.5);
      ctx.fill(GLYPHS[gi].path!);
      ctx.restore();
    };

    for (const cd of cells) {
      const x = cd.c * cell,
        y = cd.r * cell;
      ctx.fillStyle = cd.fill;
      ctx.fillRect(x, y, cell, cell);
      drawMark(x, y, cd.gi);
    }
  }

  return { cols, rows, used, total };
}
