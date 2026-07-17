// Shared render "decision core" — ported verbatim (non-drawing logic only)
// from `render()` in glyph-mosaic_20.html (source lines ~305-467). Both the
// canvas renderer (render.ts) and the SVG exporter (svg.ts) call
// `buildDecision` so their outputs are pixel-identical: this module decides,
// per grid cell, whether it is tiled, which glyph index it uses, and what
// fill color it gets — but never touches a CanvasRenderingContext2D.

import { Hue, PALETTE, snapTier } from "./palette";
import { MosaicState } from "./types";

// ---------- seedable RNG ----------
// Source: glyph-mosaic_20.html line 299 (`function mulberry32(a){...}`)
export function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- grid sizing ----------
// Source: glyph-mosaic_20.html lines 307-308 (cols/rows) and 319-320 (cell).
export function computeGrid(imgW: number, imgH: number, res: number) {
  const cols = res;
  const rows = Math.max(1, Math.round((cols * imgH) / imgW));
  const target = 1400;
  const cell = Math.max(6, Math.round(target / Math.max(cols, rows)));
  return { cols, rows, cell };
}

export interface CellDecision {
  c: number;
  r: number;
  gi: number; // glyph index (into GLYPHS)
  fill: string; // color for the cell rect
}

// buildDecision replays Pass A (tone/cutout), the distance transform, the
// region field, and Pass B color/glyph selection — WITHOUT drawing. It
// returns the list of tiled cells with their fill color + glyph index, plus
// counts, in the same row-major iteration order as v0.1's render().
export function buildDecision(
  state: MosaicState,
  cols: number,
  rows: number,
  data: Uint8ClampedArray,
  nGlyphs: number
): { cells: CellDecision[]; used: number; total: number } {
  // ---- Coherent color regions ----
  // Source: lines 330-344.
  const sep = state.sep;
  const regionCount = Math.round(5 + (1 - sep) * 15); // 5 (coarse) .. 20 (fine) regions across
  const toneLevels = Math.round(2 + (1 - sep) * 4); // 2 (coarse) .. 6 (fine) posterized tone bands
  const scale = Math.max(3, Math.round(cols / regionCount));
  const gw = Math.ceil(cols / scale) + 2,
    gh = Math.ceil(rows / scale) + 2;
  const frng = mulberry32(state.seed);
  const lat = new Float32Array(gw * gh);
  for (let i = 0; i < lat.length; i++) lat[i] = frng();
  const fieldAt = (c: number, r: number) => {
    const fx = c / scale,
      fy = r / scale,
      x0 = Math.floor(fx),
      y0 = Math.floor(fy),
      tx = fx - x0,
      ty = fy - y0;
    const a = lat[y0 * gw + x0],
      b = lat[y0 * gw + x0 + 1],
      cc = lat[(y0 + 1) * gw + x0],
      d = lat[(y0 + 1) * gw + x0 + 1];
    const top = a + (b - a) * tx,
      bot = cc + (d - cc) * tx;
    return top + (bot - top) * ty;
  };
  // per-cell scatter value (stable hash) for the low-flow end
  const hash2 = (x: number, y: number) => {
    let h = (x * 374761393 + y * 668265263 + state.seed * 2654435761) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };

  // Source: lines 351-370.
  const WHEEL = ["orange", "yellow", "green", "blue", "purple", "pink"] as const; // spectral order
  const coreIdx = Math.round(state.core * 6) % 6;
  const ex = state.expressive;
  const seq = [
    { off: -1, w: 0.9 }, // lead companion — always
    { off: 0, w: 1.0 * (1 + state.emphasis * 3) }, // core — always
    { off: 3, w: 0.6 }, // complement — always (min 3)
    { off: 1, w: 0.55 * ex }, // other analogous — opens with expressive
    { off: 2, w: 0.45 * ex }, // far — expressive only
    { off: -2, w: 0.45 * ex }, // far — expressive only
  ];
  const stot = seq.reduce((a, s) => a + s.w, 0);
  const cum: number[] = [];
  let acc = 0;
  for (const s of seq) {
    acc += s.w / stot;
    cum.push(acc);
  }
  const hueFromField = (f: number): Hue => {
    for (let i = 0; i < seq.length; i++)
      if (f <= cum[i]) return WHEEL[(((coreIdx + seq[i].off) % 6) + 6) % 6] as Hue;
    return WHEEL[coreIdx] as Hue;
  };

  const nG = nGlyphs;
  const con = state.con,
    alpT = state.alp;
  const loCut = state.dropShadow,
    hiCut = 1 - state.dropHi; // tile only the mid band [loCut, hiCut]
  const band = Math.max(0.01, hiCut - loCut);

  // --- Pass A: decide which cells get tiled, cache their tone ---
  // Source: lines 378-389.
  const N = cols * rows;
  const tiled = new Uint8Array(N),
    lumA = new Float32Array(N),
    p01A = new Float32Array(N);
  let total = 0;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c,
        p = idx * 4;
      if (alpT > 0 && data[p + 3] / 255 < alpT * 0.98) continue; // cutout via source alpha
      let lum = (0.2126 * data[p]) / 255 + (0.7152 * data[p + 1]) / 255 + (0.0722 * data[p + 2]) / 255;
      lum = Math.min(1, Math.max(0, (lum - 0.5) * con + 0.5)); // contrast
      total++;
      if (lum > hiCut || lum < loCut) continue; // knock out tonal extremes
      tiled[idx] = 1;
      lumA[idx] = lum;
      p01A[idx] = (lum - loCut) / band;
    }

  // --- Distance transform: edgeDist = cells inward from the object's silhouette ---
  // Source: lines 391-415.
  const INF = 1e6,
    dist = new Float32Array(N);
  for (let i = 0; i < N; i++) dist[i] = tiled[i] ? INF : 0;
  const D1 = 1,
    D2 = 1.4142;
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (!tiled[idx]) continue;
      let m = dist[idx];
      if (c === 0 || r === 0 || c === cols - 1 || r === rows - 1) m = Math.min(m, D1); // canvas border counts as outside
      if (c > 0) m = Math.min(m, dist[idx - 1] + D1);
      if (r > 0) m = Math.min(m, dist[idx - cols] + D1);
      if (c > 0 && r > 0) m = Math.min(m, dist[idx - cols - 1] + D2);
      if (c < cols - 1 && r > 0) m = Math.min(m, dist[idx - cols + 1] + D2);
      dist[idx] = m;
    }
  for (let r = rows - 1; r >= 0; r--)
    for (let c = cols - 1; c >= 0; c--) {
      const idx = r * cols + c;
      if (!tiled[idx]) continue;
      let m = dist[idx];
      if (c < cols - 1) m = Math.min(m, dist[idx + 1] + D1);
      if (r < rows - 1) m = Math.min(m, dist[idx + cols] + D1);
      if (c < cols - 1 && r < rows - 1) m = Math.min(m, dist[idx + cols + 1] + D2);
      if (c > 0 && r < rows - 1) m = Math.min(m, dist[idx + cols - 1] + D2);
      dist[idx] = m;
    }
  let maxD = 1;
  for (let i = 0; i < N; i++) if (tiled[i] && dist[i] < INF && dist[i] > maxD) maxD = dist[i];
  void maxD; // computed for parity with v0.1; not consumed further downstream

  // Source: lines 417-420.
  const outlineOn = state.outline;
  const outlineHue = WHEEL[Math.round(state.outlineHue * 6) % 6] as Hue;
  const outlineCol = PALETTE[outlineHue][0]; // bright tier of the chosen outline hue
  const outW = state.outlineW;

  // --- Pass B: decide fill + glyph per tiled cell ---
  // Source: lines 432-467 (drawing calls omitted; `used`/cell decisions kept).
  let used = 0;
  const ceiling = nG * (1 - 0.6 * state.vibrant);
  const cells: CellDecision[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const idx = r * cols + c;
      if (!tiled[idx]) continue;
      const p01 = p01A[idx],
        lum = lumA[idx],
        ed = dist[idx];
      const gi = Math.min(nG - 1, Math.max(0, Math.floor((1 - p01) * ceiling)));
      // outline ring: the object's perimeter takes the chosen outline colour
      if (outlineOn && ed <= outW) {
        cells.push({ c, r, gi, fill: outlineCol });
        used++;
        continue;
      }
      // hue from a low-frequency region field: posterized tone (flat territories that follow the
      // form) blended with smooth spatial blobs. Both change slowly, so hue floods and stays flat.
      const toneQ = Math.round(lum * (toneLevels - 1)) / (toneLevels - 1);
      const coherent = 0.5 * toneQ + 0.5 * fieldAt(c, r);
      const field = (1 - state.flow) * hash2(c, r) + state.flow * coherent;
      let hue = hueFromField(Math.min(0.999, Math.max(0, field)));
      if (outlineOn && state.contour > 0) {
        // interior colours flow in repeating bands parallel to the silhouette (topographic rings):
        // each ring is one of the three main colours (lead / core / complement), dithered against the
        // normal fill by the contour amount so it reads as rings without going flat.
        const bandW = Math.max(2, Math.round(scale * 0.7));
        const mains = [
          WHEEL[((coreIdx - 1) % 6 + 6) % 6],
          WHEEL[coreIdx],
          WHEEL[(coreIdx + 3) % 6],
        ] as Hue[];
        const ringIdx = ((Math.floor((ed - outW) / bandW) % 3) + 3) % 3;
        if (hash2(c + 7, r + 13) < state.contour) hue = mains[ringIdx];
      }
      // tonal spread: dark areas pull the dark palette row, light areas the hot row.
      // tonal depth: genuine shadows reach the dark tier (rust/olive/maroon/navy) for grounding;
      // spread shapes the curve — higher spread pulls darks in sooner. Brights still dominate.
      const darkFrac = Math.pow(1 - p01, 2.6 - 1.4 * state.spread);
      const rawTier = Math.min(3, Math.max(0, Math.round(darkFrac * 3)));
      const tier = snapTier(hue, rawTier); // never land on a removed swatch
      const fill = PALETTE[hue][tier];
      cells.push({ c, r, gi, fill });
      used++;
    }

  return { cells, used, total };
}
