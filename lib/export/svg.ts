// SVG export — reruns the SAME decision core as the canvas render
// (buildDecision, from lib/engine/decide.ts) but emits an SVG string
// instead of drawing pixels, so the exported vector file matches the
// canvas mosaic exactly. Mirrors lib/engine/render.ts's sampling setup
// (sample source into an offscreen cols×rows canvas, guard for jsdom's
// missing 2D canvas backend) and drawMark's per-cell transform
// (lib/engine/render.ts lines 61-73 / v0.1 glyph-mosaic_20.html lines
// 422-430): clip to the cell rect, translate to the cell center, scale by
// k=(cell/37)*weight, translate by (-18.5,-18.5), fill the glyph path in
// black. SVG has no clip-per-cell here because each glyph's own geometry
// already stays within its 37×37 viewBox and the cell scale — canvas used
// ctx.clip() defensively, but the path data itself never exceeds the box,
// so omitting the clip does not change the visible result.

import { GLYPHS, measureGlyphs } from "../engine/glyphs";
import { computeGrid, buildDecision, CellDecision } from "../engine/decide";
import { MosaicState } from "../engine/types";

let measured = false;
function ensureMeasured() {
  if (!measured) {
    measureGlyphs();
    measured = true;
  }
}

// Round to 3 decimals and strip trailing zeros to keep the file small
// while keeping the transform numerically accurate.
function r3(n: number): string {
  return (Math.round(n * 1000) / 1000).toString();
}

function escapeAttr(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
}

export function renderMosaicSVG(state: MosaicState, source: CanvasImageSource): string {
  ensureMeasured();

  const srcW = (source as any).width || (source as any).videoWidth;
  const srcH = (source as any).height || (source as any).videoHeight;
  const { cols, rows, cell } = computeGrid(srcW, srcH, state.res);

  const sampler = document.createElement("canvas");
  sampler.width = cols;
  sampler.height = rows;
  const sctx = sampler.getContext("2d", { willReadFrequently: true });
  // jsdom has no real 2D canvas backend unless the optional "canvas" npm
  // package is installed, so getContext("2d") returns null there. In every
  // real browser this is always non-null; this guard only lets the export
  // path run under jsdom with empty/zeroed pixel data instead of crashing.
  const data = sctx
    ? (() => {
        sctx.clearRect(0, 0, cols, rows);
        sctx.drawImage(source, 0, 0, cols, rows);
        return sctx.getImageData(0, 0, cols, rows).data;
      })()
    : new Uint8ClampedArray(cols * rows * 4);

  const { cells } = buildDecision(state, cols, rows, data, GLYPHS.length);

  const width = cols * cell;
  const height = rows * cell;
  const bg = state.mode === "white" ? "#FFFFFF" : "#000000";

  // <defs>: one <path id="gN"> per glyph, joining each glyph's multiple `d`
  // subpaths into a single `d` string separated by spaces — matching how
  // measureGlyphs/Path2D.addPath concatenated them into one fillable path.
  const defs = GLYPHS.map(
    (g, i) => `<path id="g${i}" d="${escapeAttr(g.d.join(" "))}"/>`
  ).join("");

  // Grouping choice: color <rect> elements are grouped by distinct fill
  // color under `<g fill="COLOR">` (one group per palette swatch actually
  // used), since many cells share the same fill and hoisting it to the
  // group avoids repeating the attribute on every <rect>. All <use> glyph
  // marks are black (matching drawMark's ctx.fillStyle = "#000"), so they
  // are all wrapped in a single `<g fill="#000">` regardless of cell count.
  const byFill = new Map<string, CellDecision[]>();
  for (const cd of cells) {
    const list = byFill.get(cd.fill);
    if (list) list.push(cd);
    else byFill.set(cd.fill, [cd]);
  }

  const rectGroups: string[] = [];
  for (const [fill, list] of byFill) {
    const rects = list
      .map((cd) => {
        const x = cd.c * cell;
        const y = cd.r * cell;
        return `<rect x="${r3(x)}" y="${r3(y)}" width="${r3(cell)}" height="${r3(cell)}"/>`;
      })
      .join("");
    rectGroups.push(`<g fill="${escapeAttr(fill)}">${rects}</g>`);
  }

  const k = (cell / 37) * state.weight;
  const uses = cells
    .map((cd) => {
      const x = cd.c * cell;
      const y = cd.r * cell;
      const cx = x + cell / 2;
      const cy = y + cell / 2;
      return `<use href="#g${cd.gi}" transform="translate(${r3(cx)},${r3(cy)}) scale(${r3(k)}) translate(-18.5,-18.5)"/>`;
    })
    .join("");

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${r3(width)}" height="${r3(height)}" viewBox="0 0 ${r3(width)} ${r3(height)}">` +
    `<rect x="0" y="0" width="${r3(width)}" height="${r3(height)}" fill="${bg}"/>` +
    `<defs>${defs}</defs>` +
    rectGroups.join("") +
    `<g fill="#000">${uses}</g>` +
    `</svg>`;

  return svg;
}
