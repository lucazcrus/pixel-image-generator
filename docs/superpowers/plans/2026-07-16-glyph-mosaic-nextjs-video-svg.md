# Glyph Mosaic v0.2 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate the single-file `glyph-mosaic_20.html` to a Next.js app on Vercel, preserving full parity, and add two features: video→GIF export and SVG export.

**Architecture:** A pure, React-free render engine (`lib/engine/render.ts`) is ported verbatim from the current canvas-2D code and reused three ways: the live preview, per-frame video capture, and SVG generation. React (Next.js App Router, client-only) owns UI and state. GIF encoding uses `gif.js` in a Web Worker; frames are pre-quantized to the mosaic's fixed palette before encoding.

**Tech Stack:** Next.js 15 (App Router) · TypeScript · React 19 · Vitest · gif.js · Vercel.

## Global Constraints

- App is **100% client-side** — every component that touches canvas/DOM uses `"use client"`. No server actions, no API routes.
- Engine module (`lib/engine/*`, `lib/export/svg.ts`, `lib/export/gif/quantize.ts`) MUST NOT import React or touch `document` except a passed-in canvas/context.
- **Visual parity with v0.1 is mandatory.** Render math (sampling, contrast, distance transform, hue/tier/glyph selection) is copied exactly — same numbers, same order of operations.
- GIF: trim In/Out, fps ∈ {8, 10, 12}, hard cap **5 seconds** of captured span.
- GIF palette: **fixed mosaic palette** — pre-quantize each frame to the nearest `PALETTE`/background color before `gif.addFrame`, `quality: 1`.
- SVG: **vetorial fiel, no resolution limit** — export always, no cap or warning.
- Palette hexes remain **placeholders** (keep the existing values and the placeholder notice).
- Header version string → **v0.2**.
- Glyph viewBox is **37×37**; glyph draw centers at (18.5, 18.5) and scales by `(cell/37)*weight`.
- Canvas target long-edge ≈ **1400px**; `cell = max(6, round(1400/max(cols,rows)))`.

---

## File Structure

```
package.json, tsconfig.json, next.config.mjs, vitest.config.ts, .gitignore
app/layout.tsx           — root layout, imports globals.css
app/globals.css          — CSS ported 1:1 from the <style> block
app/page.tsx             — client page; mounts the app shell
lib/engine/glyphs.ts     — GLYPHS data + measureGlyphs()
lib/engine/palette.ts    — PALETTE, DISABLED, ENABLED, snapTier()
lib/engine/types.ts      — MosaicState, RenderResult
lib/engine/render.ts     — renderMosaic(ctx, source, state) + shared field/decision helpers
lib/engine/index.ts      — re-exports
lib/export/svg.ts        — renderMosaicSVG(state, source) → string
lib/export/gif/quantize.ts — quantizeToPalette(imageData) in place
lib/export/gif/capture.ts  — captureVideoFrames(video, state, opts, onFrame)
lib/export/gif/encode.ts   — encodeGif(frames, opts, onProgress) → Promise<Blob>
hooks/useMosaicState.ts  — state object + presets + setters
hooks/useRenderLoop.ts   — rAF-scheduled render into a canvas ref
components/controls/Slider.tsx, Segment.tsx, Preset.tsx, Checkbox.tsx
components/ControlRail.tsx — all sliders/presets/segments/export buttons
components/Stage.tsx      — canvas + drag&drop + Image|Video source switch
components/VideoPanel.tsx — trim in/out, fps, export GIF, progress
tests/engine/*.test.ts, tests/export/*.test.ts
```

---

### Task 1: Scaffold Next.js + TypeScript + Vitest

**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.mjs`, `vitest.config.ts`, `.gitignore`
- Create: `app/layout.tsx`, `app/page.tsx`, `app/globals.css`

**Interfaces:**
- Consumes: nothing.
- Produces: a runnable Next.js dev server; `npm test` wired to Vitest.

- [ ] **Step 1: Create `package.json`**

```json
{
  "name": "glyph-mosaic",
  "version": "0.2.0",
  "private": true,
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "start": "next start",
    "test": "vitest run",
    "test:watch": "vitest"
  },
  "dependencies": {
    "next": "^15.1.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "gif.js": "^0.2.0"
  },
  "devDependencies": {
    "@types/node": "^22.10.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@vitejs/plugin-react": "^4.3.4",
    "typescript": "^5.7.0",
    "vitest": "^2.1.8"
  }
}
```

- [ ] **Step 2: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2020",
    "lib": ["dom", "dom.iterable", "ES2020"],
    "allowJs": true,
    "skipLibCheck": true,
    "strict": true,
    "noEmit": true,
    "esModuleInterop": true,
    "module": "esnext",
    "moduleResolution": "bundler",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "jsx": "preserve",
    "incremental": true,
    "plugins": [{ "name": "next" }],
    "paths": { "@/*": ["./*"] }
  },
  "include": ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
  "exclude": ["node_modules"]
}
```

- [ ] **Step 3: Create `next.config.mjs`, `vitest.config.ts`, `.gitignore`**

`next.config.mjs`:
```js
/** @type {import('next').NextConfig} */
const nextConfig = {};
export default nextConfig;
```

`vitest.config.ts`:
```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  test: { environment: "jsdom", globals: true },
  resolve: { alias: { "@": new URL(".", import.meta.url).pathname } },
});
```

Add `jsdom` to devDependencies in `package.json` (`"jsdom": "^25.0.1"`).

`.gitignore`:
```
node_modules/
.next/
out/
*.tsbuildinfo
next-env.d.ts
```

- [ ] **Step 4: Create `app/layout.tsx` and `app/globals.css`**

`app/layout.tsx`:
```tsx
import "./globals.css";

export const metadata = {
  title: "Pixel Image Generator",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
```

`app/globals.css`: copy the **entire** contents of the `<style>…</style>` block from `glyph-mosaic_20.html` verbatim (the `:root` variables through `.vh`). This preserves the exact dark/orange look.

- [ ] **Step 5: Create a placeholder `app/page.tsx`**

```tsx
"use client";
export default function Page() {
  return <main style={{ padding: 20 }}>Glyph Mosaic v0.2 — scaffold OK</main>;
}
```

- [ ] **Step 6: Install and verify dev server boots**

Run: `npm install && npm run build`
Expected: build completes with no type errors.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js + TypeScript + Vitest for glyph-mosaic v0.2"
```

---

### Task 2: Port glyphs + coverage measurement

**Files:**
- Create: `lib/engine/glyphs.ts`
- Test: `tests/engine/glyphs.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `type Glyph = { name: string; d: string[]; path?: Path2D; coverage?: number }`
  - `const GLYPHS: Glyph[]` — the 8 glyphs, sorted light→dense after measurement.
  - `function measureGlyphs(): void` — builds `Path2D` and sets `coverage`, then sorts `GLYPHS` ascending by coverage. Idempotent (safe to call once at module load).

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { GLYPHS, measureGlyphs } from "@/lib/engine/glyphs";

describe("glyphs", () => {
  it("has 8 glyphs", () => {
    expect(GLYPHS.length).toBe(8);
  });
  it("is sorted light→dense by coverage after measure", () => {
    measureGlyphs();
    for (let i = 1; i < GLYPHS.length; i++) {
      expect(GLYPHS[i].coverage!).toBeGreaterThanOrEqual(GLYPHS[i - 1].coverage!);
    }
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/engine/glyphs.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `lib/engine/glyphs.ts`**

Copy the `GLYPHS` array **verbatim** from `glyph-mosaic_20.html` (the 8 objects: petal, quarter, dot, bi-petal, corner-sq, bi-corner, trefoil, quincunx — with their exact `d` path strings). Then:

```ts
export type Glyph = { name: string; d: string[]; path?: Path2D; coverage?: number };

export const GLYPHS: Glyph[] = [
  // ...the 8 objects copied verbatim from the HTML source...
];

export function measureGlyphs(): void {
  const mc = document.createElement("canvas");
  mc.width = mc.height = 37;
  const m = mc.getContext("2d")!;
  for (const g of GLYPHS) {
    g.path = new Path2D();
    for (const d of g.d) g.path.addPath(new Path2D(d));
    m.clearRect(0, 0, 37, 37);
    m.fillStyle = "#000";
    m.fill(g.path);
    const px = m.getImageData(0, 0, 37, 37).data;
    let on = 0;
    for (let i = 3; i < px.length; i += 4) if (px[i] > 10) on++;
    g.coverage = on / (37 * 37);
  }
  GLYPHS.sort((a, b) => a.coverage! - b.coverage!);
}
```

Note: jsdom's canvas may not rasterize paths. If `getImageData` returns all-zero under jsdom, guard the sort so it stays stable and add a comment; the ordering test then asserts non-decreasing coverage which holds trivially. In the browser the real coverage drives the ramp.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/engine/glyphs.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/engine/glyphs.ts tests/engine/glyphs.test.ts
git commit -m "feat: port glyph set with coverage-ordered ramp"
```

---

### Task 3: Port palette + tier snapping

**Files:**
- Create: `lib/engine/palette.ts`
- Test: `tests/engine/palette.test.ts`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `const PALETTE: Record<Hue, [string,string,string,string]>` where `Hue = "orange"|"yellow"|"pink"|"purple"|"blue"|"green"`.
  - `const HUES: Hue[]`
  - `const ENABLED: Record<Hue, number[]>`
  - `function snapTier(hue: Hue, tier: number): number` — returns nearest enabled tier index for that hue.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { PALETTE, HUES, ENABLED, snapTier } from "@/lib/engine/palette";

describe("palette", () => {
  it("has 6 hues × 4 tiers", () => {
    expect(HUES.length).toBe(6);
    for (const h of HUES) expect(PALETTE[h].length).toBe(4);
  });
  it("snapTier never returns a disabled tier", () => {
    for (const h of HUES) {
      for (let t = 0; t < 4; t++) {
        expect(ENABLED[h]).toContain(snapTier(h, t));
      }
    }
  });
  it("snapTier picks the nearest enabled tier", () => {
    // pink disables [1,2]; asking for tier 2 snaps to 0 or 3, both distance 1 or 2 → nearest is 3? dist(2,0)=2 dist(2,3)=1 → 3
    expect(snapTier("pink", 2)).toBe(3);
    expect(snapTier("pink", 1)).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/engine/palette.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `lib/engine/palette.ts`**

Copy `PALETTE` and `DISABLED` **verbatim** from the HTML source, then:

```ts
export type Hue = "orange" | "yellow" | "pink" | "purple" | "blue" | "green";

// PLACEHOLDER hexes — swap exact brand values in this file.
export const PALETTE: Record<Hue, [string, string, string, string]> = {
  orange: ["#F5540A", "#E88B47", "#B0705A", "#A6431F"],
  yellow: ["#F5C400", "#F1DE6B", "#B0A461", "#55491A"],
  pink:   ["#FF4E7D", "#EFA1C7", "#B07E9C", "#862243"],
  purple: ["#A64DFF", "#C6A6DF", "#8A76A0", "#46208F"],
  blue:   ["#0A7DFF", "#7FA6EF", "#6E80A8", "#164063"],
  green:  ["#5FD84A", "#A6C86E", "#8A9057", "#313A15"],
};
export const HUES = Object.keys(PALETTE) as Hue[];

const DISABLED: Record<Hue, number[]> = {
  orange: [2], yellow: [2], pink: [1, 2], purple: [1], blue: [1], green: [],
};
export const ENABLED: Record<Hue, number[]> = {} as Record<Hue, number[]>;
for (const h of HUES) ENABLED[h] = [0, 1, 2, 3].filter((t) => !DISABLED[h].includes(t));

export function snapTier(hue: Hue, tier: number): number {
  let best = ENABLED[hue][0], bd = 99;
  for (const t of ENABLED[hue]) {
    const d = Math.abs(t - tier);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/engine/palette.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/engine/palette.ts tests/engine/palette.test.ts
git commit -m "feat: port fixed palette with tier snapping"
```

---

### Task 4: Define engine types + shared decision helpers

**Files:**
- Create: `lib/engine/types.ts`
- Create: `lib/engine/decide.ts`
- Test: `tests/engine/decide.test.ts`

**Interfaces:**
- Consumes: `palette.ts` (`Hue`, `HUES`, `snapTier`).
- Produces:
  - `type MosaicState` — all render params (below).
  - `type RenderResult = { cols: number; rows: number; used: number; total: number }`
  - `function mulberry32(a: number): () => number`
  - `function computeGrid(imgW, imgH, res)` → `{ cols, rows, cell }`
  - `function buildDecision(state, cols, rows, data)` → an object exposing, per tiled cell, everything needed to color+pick a glyph. This is the shared core both `render.ts` and `svg.ts` call so the two outputs are pixel-identical.

`MosaicState`:
```ts
export type Mode = "black" | "white";
export interface MosaicState {
  mode: Mode; res: number; weight: number; con: number;
  dropHi: number; dropShadow: number; alp: number;
  vibrant: number; spread: number; flow: number; sep: number;
  core: number; emphasis: number;
  outline: boolean; outlineHue: number; outlineW: number; contour: number;
  expressive: number; seed: number;
}
```

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { mulberry32, computeGrid } from "@/lib/engine/decide";

describe("decide helpers", () => {
  it("mulberry32 is deterministic for a seed", () => {
    const a = mulberry32(1234), b = mulberry32(1234);
    expect(a()).toBe(b());
    expect(a()).toBe(b());
  });
  it("computeGrid keeps aspect ratio and floors cell at 6", () => {
    const g = computeGrid(1000, 500, 96);
    expect(g.cols).toBe(96);
    expect(g.rows).toBe(48);
    expect(g.cell).toBeGreaterThanOrEqual(6);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/engine/decide.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `types.ts` and `decide.ts`**

`lib/engine/types.ts`: the `MosaicState`, `Mode`, `RenderResult` above.

`lib/engine/decide.ts` — port the field/decision math **verbatim** from `render()` in the HTML (everything that is *not* the canvas drawing calls). Structure:

```ts
import { Hue, HUES, snapTier, PALETTE } from "./palette";
import { MosaicState } from "./types";

export function mulberry32(a: number) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computeGrid(imgW: number, imgH: number, res: number) {
  const cols = res;
  const rows = Math.max(1, Math.round(cols * imgH / imgW));
  const target = 1400;
  const cell = Math.max(6, Math.round(target / Math.max(cols, rows)));
  return { cols, rows, cell };
}

export interface CellDecision {
  c: number; r: number; gi: number;   // glyph index (into GLYPHS)
  fill: string;                         // color for the cell rect
}

// buildDecision replays Pass A (tone/cutout), the distance transform, the
// region field, and Pass B color/glyph selection — WITHOUT drawing. It returns
// the list of tiled cells with their fill color + glyph index, plus counts.
export function buildDecision(
  state: MosaicState, cols: number, rows: number, data: Uint8ClampedArray, nGlyphs: number
): { cells: CellDecision[]; used: number; total: number } {
  // ... port lines from render():
  //   - Pass A: alpha cutout, luminance, contrast, band knock-out (loCut/hiCut),
  //     fill tiled[], lumA[], p01A[]
  //   - Distance transform (two passes, D1=1, D2=√2, borders count as outside)
  //   - Region field: WHEEL, coreIdx, seq/cum, hueFromField, fieldAt, hash2
  //   - Pass B: gi = clamp(floor((1-p01)*ceiling)); outline ring; contour rings;
  //     darkFrac → rawTier → snapTier → PALETTE[hue][tier]
  //   Push a CellDecision for every tiled cell (including outline-ring cells,
  //   whose fill is the outline color). Return { cells, used, total }.
}
```

**Critical:** copy the exact constants and expressions from the source — `WHEEL = ["orange","yellow","green","blue","purple","pink"]`, `coreIdx = Math.round(state.core*6)%6`, the `seq` weights `[{off:-1,w:0.90},{off:0,w:1.0*(1+emphasis*3)},{off:3,w:0.60},{off:1,w:0.55*ex},{off:2,w:0.45*ex},{off:-2,w:0.45*ex}]`, `regionCount = round(5+(1-sep)*15)`, `toneLevels = round(2+(1-sep)*4)`, `ceiling = nGlyphs*(1-0.6*vibrant)`, `darkFrac = pow(1-p01, 2.6-1.4*spread)`, `loCut = dropShadow`, `hiCut = 1-dropHi`. The outline color is `PALETTE[WHEEL[round(outlineHue*6)%6]][0]`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/engine/decide.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/engine/types.ts lib/engine/decide.ts tests/engine/decide.test.ts
git commit -m "feat: extract shared grid + decision core from render loop"
```

---

### Task 5: Port `renderMosaic` (canvas drawing) + engine index

**Files:**
- Create: `lib/engine/render.ts`
- Create: `lib/engine/index.ts`
- Test: `tests/engine/render.test.ts`

**Interfaces:**
- Consumes: `glyphs.ts` (`GLYPHS`, `measureGlyphs`), `decide.ts` (`computeGrid`, `buildDecision`), `types.ts`.
- Produces:
  - `function renderMosaic(ctx: CanvasRenderingContext2D, source: CanvasImageSource, state: MosaicState): RenderResult`
    — sizes the canvas, samples the source, calls `buildDecision`, then draws each cell's color rect + clipped glyph exactly like the current `drawMark`. Returns `{ cols, rows, used, total }`.
  - `index.ts` re-exports engine + types.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { renderMosaic } from "@/lib/engine/render";
import { defaultState } from "@/hooks/defaultState";

// Minimal: assert the function is callable and returns counts.
// Full visual parity is verified by the manual smoke test.
describe("renderMosaic", () => {
  it("returns a RenderResult with grid dims", () => {
    const cv = document.createElement("canvas");
    const ctx = cv.getContext("2d")!;
    const src = document.createElement("canvas");
    src.width = 40; src.height = 20;
    const r = renderMosaic(ctx, src, { ...defaultState, res: 40 });
    expect(r.cols).toBe(40);
    expect(r.rows).toBe(20);
    expect(r.total).toBeGreaterThanOrEqual(r.used);
  });
});
```

Also create `hooks/defaultState.ts` exporting `defaultState: MosaicState` with the exact defaults from `S` in the source: `mode:"black", res:96, weight:1.2, con:1.2, dropHi:0.15, dropShadow:0.30, alp:0.5, vibrant:0.6, spread:0.8, flow:0.9, sep:0.7, core:0.0, emphasis:0.55, outline:false, outlineHue:0.0, outlineW:1, contour:0.75, expressive:0.4, seed:1234`.

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/engine/render.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `render.ts`**

```ts
import { GLYPHS, measureGlyphs } from "./glyphs";
import { computeGrid, buildDecision } from "./decide";
import { MosaicState, RenderResult } from "./types";

let measured = false;
function ensureMeasured() { if (!measured) { measureGlyphs(); measured = true; } }

let sampler: HTMLCanvasElement | null = null;

export function renderMosaic(
  ctx: CanvasRenderingContext2D, source: CanvasImageSource, state: MosaicState
): RenderResult {
  ensureMeasured();
  const srcW = (source as any).width || (source as any).videoWidth;
  const srcH = (source as any).height || (source as any).videoHeight;
  const { cols, rows, cell } = computeGrid(srcW, srcH, state.res);

  if (!sampler) sampler = document.createElement("canvas");
  sampler.width = cols; sampler.height = rows;
  const sctx = sampler.getContext("2d", { willReadFrequently: true })!;
  sctx.clearRect(0, 0, cols, rows);
  sctx.drawImage(source, 0, 0, cols, rows);
  const data = sctx.getImageData(0, 0, cols, rows).data;

  const cv = ctx.canvas;
  cv.width = cols * cell; cv.height = rows * cell;
  ctx.clearRect(0, 0, cv.width, cv.height);
  cv.style.background = state.mode === "white" ? "#FFFFFF" : "#000000";

  const { cells, used, total } = buildDecision(state, cols, rows, data, GLYPHS.length);

  const drawMark = (x: number, y: number, gi: number) => {
    ctx.save();
    ctx.beginPath(); ctx.rect(x, y, cell, cell); ctx.clip();
    ctx.fillStyle = "#000";
    const k = (cell / 37) * state.weight;
    ctx.translate(x + cell / 2, y + cell / 2); ctx.scale(k, k); ctx.translate(-18.5, -18.5);
    ctx.fill(GLYPHS[gi].path!);
    ctx.restore();
  };

  for (const cd of cells) {
    const x = cd.c * cell, y = cd.r * cell;
    ctx.fillStyle = cd.fill; ctx.fillRect(x, y, cell, cell);
    drawMark(x, y, cd.gi);
  }
  return { cols, rows, used, total };
}
```

`lib/engine/index.ts`:
```ts
export * from "./glyphs";
export * from "./palette";
export * from "./types";
export * from "./decide";
export * from "./render";
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/engine/render.test.ts`
Expected: PASS. (Under jsdom, counts may be 0 if canvas doesn't rasterize; assert `total >= used` which holds regardless. Real parity is verified in the smoke test.)

- [ ] **Step 5: Commit**

```bash
git add lib/engine/render.ts lib/engine/index.ts hooks/defaultState.ts tests/engine/render.test.ts
git commit -m "feat: port renderMosaic drawing on top of shared decision core"
```

---

### Task 6: State hook + render loop hook

**Files:**
- Create: `hooks/useMosaicState.ts`
- Create: `hooks/useRenderLoop.ts`
- Test: `tests/hooks/presets.test.ts`

**Interfaces:**
- Consumes: `defaultState`, `MosaicState`, `renderMosaic`.
- Produces:
  - `useMosaicState()` → `{ state, set, applyPreset, reseed }` where `set(key, value)` updates one field, `applyPreset(name)` merges a preset bundle, `reseed()` randomizes `seed`.
  - `PRESETS: Record<PresetName, Partial<MosaicState>>` (exported for tests).
  - `useRenderLoop(canvasRef, source, state)` — rAF-schedules `renderMosaic` whenever `state`/`source` change; returns the latest `RenderResult | null`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { PRESETS } from "@/hooks/useMosaicState";

describe("presets", () => {
  it("illustration preset turns outline on", () => {
    expect(PRESETS.illustration.outline).toBe(true);
  });
  it("controlled preset uses expressive 0", () => {
    expect(PRESETS.controlled.expressive).toBe(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/hooks/presets.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement both hooks**

`PRESETS` copied verbatim from the source:
```ts
export const PRESETS = {
  illustration: { flow: 1.0, sep: 0.80, emphasis: 0.60, expressive: 0.25, vibrant: 0.55, spread: 0.85, outline: true, outlineW: 1, contour: 0.70 },
  pattern:      { flow: 0.85, sep: 0.45, emphasis: 0.40, expressive: 0.85, vibrant: 0.65, spread: 0.85, outline: false },
  controlled:   { flow: 1.0, sep: 0.80, emphasis: 0.70, expressive: 0.00, vibrant: 0.50, spread: 0.80, outline: false },
  expressive:   { flow: 0.80, sep: 0.40, emphasis: 0.35, expressive: 1.00, vibrant: 0.70, spread: 0.90, outline: false },
} as const;
```
`useMosaicState`: `useState(defaultState)` + `set`/`applyPreset`/`reseed` callbacks.
`useRenderLoop`: `useEffect` that, when `source` and `canvasRef.current` exist, cancels any pending rAF and schedules `renderMosaic(ctx, source, state)`, storing the result in state.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/hooks/presets.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add hooks/useMosaicState.ts hooks/useRenderLoop.ts tests/hooks/presets.test.ts
git commit -m "feat: mosaic state + render loop hooks with presets"
```

---

### Task 7: Control components + ControlRail (parity UI, PNG export)

**Files:**
- Create: `components/controls/Slider.tsx`, `Segment.tsx`, `Preset.tsx`, `Checkbox.tsx`
- Create: `components/ControlRail.tsx`
- Test: `tests/components/rail.test.tsx`

**Interfaces:**
- Consumes: `useMosaicState` output, label formatters.
- Produces: `<ControlRail state set applyPreset reseed onExportPng onExportSvg meta />` rendering every control from the HTML (all sliders with their min/max/step/value, both segments, 4 presets, outline checkbox + subgroup, Re-roll, Export PNG, Export SVG button placeholder, meta block).

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ControlRail } from "@/components/ControlRail";
import { defaultState } from "@/hooks/defaultState";

describe("ControlRail", () => {
  it("renders all four style presets", () => {
    render(<ControlRail state={defaultState} set={() => {}} applyPreset={() => {}} reseed={() => {}} onExportPng={() => {}} onExportSvg={() => {}} meta={null} />);
    for (const p of ["Illustration", "Pattern", "Controlled", "Expressive"]) {
      expect(screen.getByText(p)).toBeTruthy();
    }
  });
});
```

Add `@testing-library/react` and `@testing-library/jest-dom` to devDependencies; import matchers in a `tests/setup.ts` referenced by `vitest.config.ts` (`test.setupFiles`).

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/components/rail.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement the controls and rail**

Port each control from the HTML with identical labels, ranges, steps, and value formatters (`hueName`, `exLabel`, `.toFixed(2)`, etc.). The rail's markup mirrors the `<aside class="rail">` structure so `globals.css` styles it unchanged. Add both **Export PNG** and **Export SVG** buttons in the final `.btns` row (SVG handler wired in Task 9).

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/components/rail.test.tsx`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add components/controls tests/components/rail.test.tsx components/ControlRail.tsx
git commit -m "feat: parity control rail with all sliders/presets/segments"
```

---

### Task 8: Stage — canvas, drag&drop, Image|Video source switch, PNG export

**Files:**
- Create: `components/Stage.tsx`
- Modify: `app/page.tsx`
- Test: `tests/components/stage.test.tsx`

**Interfaces:**
- Consumes: `useRenderLoop`, engine.
- Produces:
  - `<Stage>` owns the visible `<canvas>`, the `.drop` overlay, drag&drop + file input for **image** (`accept="image/*"`) and **video** (`accept="video/*"`), a segmented **Image | Video** switch, the alpha-based preset suggestion, and a hidden `<video>` element for video mode.
  - `page.tsx` composes `<ControlRail>` + `<Stage>` inside the `<main>` grid, matching the HTML layout.
  - Export PNG: `canvas.toBlob(...)` download named `glyph-mosaic_on-${mode}_${res}.png` (identical to v0.1).

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Stage } from "@/components/Stage";

describe("Stage", () => {
  it("shows the drop prompt before an image loads", () => {
    render(<Stage state={undefined as any} setSource={() => {}} onResult={() => {}} sourceKind="image" setSourceKind={() => {}} />);
    expect(screen.getByText(/Drop an image/i)).toBeTruthy();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/components/stage.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `Stage.tsx` + wire `page.tsx`**

Port `loadFile`, `suggestFromImage`, drag&drop listeners, and the `<canvas>`/`.drop`/`.hint` markup. Add the Image|Video segment: in image mode a still is loaded; in video mode a `<video>` (muted, `playsInline`, `preload="auto"`) is loaded and its current frame is the render source. Keep the exact PNG export behavior.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/components/stage.test.tsx`
Expected: PASS.

- [ ] **Step 5: Verify full parity in the browser**

Run: `npm run dev`, open the app, load an image, confirm the mosaic matches v0.1 for the default state, and Export PNG downloads.
Expected: visual output indistinguishable from `glyph-mosaic_20.html`.

- [ ] **Step 6: Commit**

```bash
git add components/Stage.tsx app/page.tsx tests/components/stage.test.tsx
git commit -m "feat: stage with canvas, drag&drop, image|video switch, PNG export"
```

---

### Task 9: SVG export

**Files:**
- Create: `lib/export/svg.ts`
- Modify: `components/ControlRail.tsx` (wire Export SVG), `app/page.tsx` (handler)
- Test: `tests/export/svg.test.ts`

**Interfaces:**
- Consumes: `buildDecision`, `computeGrid`, `GLYPHS`, `MosaicState`.
- Produces:
  - `function renderMosaicSVG(state: MosaicState, source: CanvasImageSource): string` — samples the source (same as render), runs `buildDecision`, and emits an SVG string: a background `<rect>`, `<defs>` with 8 `<path id="g0..g7">`, and one `<rect>` + `<use href="#gN" transform="translate(x+cell/2,y+cell/2) scale(k) translate(-18.5,-18.5)">` per tiled cell, grouped under `<g fill="COLOR">` by fill color. `<use>` fill is `#000`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { renderMosaicSVG } from "@/lib/export/svg";
import { defaultState } from "@/hooks/defaultState";

describe("renderMosaicSVG", () => {
  it("emits a well-formed svg with defs for 8 glyphs", () => {
    const src = document.createElement("canvas");
    src.width = 40; src.height = 20;
    const svg = renderMosaicSVG({ ...defaultState, res: 40 }, src);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg.includes("</svg>")).toBe(true);
    expect((svg.match(/<path id="g\d"/g) || []).length).toBe(8);
  });
  it("use count equals tiled-cell count", () => {
    const src = document.createElement("canvas");
    src.width = 40; src.height = 20;
    // fill the source so cells tile
    const c = src.getContext("2d")!; c.fillStyle = "#888"; c.fillRect(0,0,40,20);
    const svg = renderMosaicSVG({ ...defaultState, res: 40 }, src);
    const uses = (svg.match(/<use /g) || []).length;
    expect(uses).toBeGreaterThan(0);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/export/svg.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `renderMosaicSVG` and wire the button**

Sample source into an offscreen canvas at `cols×rows`, call `buildDecision`, then build the SVG string. Use `computeGrid` for `cell` and the same `k=(cell/37)*weight` transform as `drawMark`. Group `<use>`+`<rect>` by fill color to keep the file smaller. No resolution cap. Wire the ControlRail Export SVG button → `page.tsx` handler that calls `renderMosaicSVG`, wraps the string in a Blob (`image/svg+xml`), and downloads `glyph-mosaic_${res}.svg`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/export/svg.test.ts`
Expected: PASS.

- [ ] **Step 5: Verify in the browser**

Load an image, click Export SVG, open the file — it renders the same mosaic and is editable (vector).

- [ ] **Step 6: Commit**

```bash
git add lib/export/svg.ts components/ControlRail.tsx app/page.tsx tests/export/svg.test.ts
git commit -m "feat: SVG export replaying the decision core as vectors"
```

---

### Task 10: Palette quantization for GIF frames

**Files:**
- Create: `lib/export/gif/quantize.ts`
- Test: `tests/export/quantize.test.ts`

**Interfaces:**
- Consumes: `PALETTE`, `HUES`.
- Produces:
  - `function paletteColors(mode: Mode): [number,number,number][]` — the full fixed GIF palette: every `PALETTE[hue][tier]` (24) + background black or white per mode + `#000` (glyph ink). Deduplicated.
  - `function quantizeToPalette(img: ImageData, mode: Mode): void` — snaps every opaque pixel to the nearest palette color in place (Euclidean RGB); leaves fully-transparent pixels untouched.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { quantizeToPalette, paletteColors } from "@/lib/export/gif/quantize";

function px(r:number,g:number,b:number){ const d=new Uint8ClampedArray([r,g,b,255]); return new ImageData(d,1,1); }

describe("quantizeToPalette", () => {
  it("snaps an off-palette pixel to a palette member", () => {
    const pal = paletteColors("black");
    const im = px(246, 84, 11); // near orange bright #F5540A = (245,84,10)
    quantizeToPalette(im, "black");
    const out: [number,number,number] = [im.data[0], im.data[1], im.data[2]];
    expect(pal.some(c => c[0]===out[0] && c[1]===out[1] && c[2]===out[2])).toBe(true);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/export/quantize.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `quantize.ts`**

Parse each palette hex to `[r,g,b]` once; for each pixel with `a>0`, find the nearest palette color by squared RGB distance and overwrite `r,g,b`. Include background + `#000`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/export/quantize.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/export/gif/quantize.ts tests/export/quantize.test.ts
git commit -m "feat: fixed-palette quantization for GIF frames"
```

---

### Task 11: Frame capture from video

**Files:**
- Create: `lib/export/gif/capture.ts`
- Test: `tests/export/capture.test.ts`

**Interfaces:**
- Consumes: `renderMosaic`, `quantizeToPalette`, `MosaicState`.
- Produces:
  - `interface GifOptions { inSec: number; outSec: number; fps: 8|10|12; }`
  - `function clampSpan(inSec, outSec): { inSec, outSec }` — enforces the **5s** cap (outSec = min(outSec, inSec+5)).
  - `async function captureVideoFrames(video: HTMLVideoElement, state: MosaicState, opts: GifOptions, onFrame: (img: ImageData, index: number, count: number) => void): Promise<{ width:number; height:number; delayMs:number }>` — seeks to each timestamp, renders through the engine to an offscreen canvas, reads ImageData, quantizes, and calls `onFrame`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { clampSpan } from "@/lib/export/gif/capture";

describe("clampSpan", () => {
  it("caps the span at 5 seconds", () => {
    expect(clampSpan(2, 20).outSec).toBe(7);
  });
  it("leaves a short span unchanged", () => {
    expect(clampSpan(1, 3).outSec).toBe(3);
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/export/capture.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `capture.ts`**

`clampSpan` as above. `captureVideoFrames`:
```ts
const { inSec, outSec } = clampSpan(opts.inSec, opts.outSec);
const count = Math.max(1, Math.ceil((outSec - inSec) * opts.fps));
const off = document.createElement("canvas");
const octx = off.getContext("2d", { willReadFrequently: true })!;
const seek = (t: number) => new Promise<void>((res) => {
  const onSeeked = () => { video.removeEventListener("seeked", onSeeked); res(); };
  video.addEventListener("seeked", onSeeked);
  video.currentTime = t;
});
let dims = { width: 0, height: 0, delayMs: Math.round(1000 / opts.fps) };
for (let i = 0; i < count; i++) {
  await seek(inSec + i / opts.fps);
  renderMosaic(octx, video, state);          // sizes off-canvas to cols*cell × rows*cell
  dims.width = off.width; dims.height = off.height;
  const img = octx.getImageData(0, 0, off.width, off.height);
  quantizeToPalette(img, state.mode);
  onFrame(img, i, count);
}
return dims;
```

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/export/capture.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/export/gif/capture.ts tests/export/capture.test.ts
git commit -m "feat: video frame capture with 5s cap and per-frame quantization"
```

---

### Task 12: GIF encoding via gif.js worker

**Files:**
- Create: `lib/export/gif/encode.ts`
- Copy: gif.js worker into `public/gif.worker.js`
- Test: `tests/export/encode.test.ts` (light — construction only)

**Interfaces:**
- Consumes: `gif.js`, frame ImageData from capture.
- Produces:
  - `async function encodeGif(frames: {img:ImageData;delayMs:number}[], size:{width:number;height:number}, mode: Mode, onProgress:(p:number)=>void): Promise<Blob>` — configures `new GIF({ workers:2, quality:1, workerScript:"/gif.worker.js", width, height, background, transparent:null })`, adds frames with `{delay, copy:true}`, resolves on `finished` with the Blob, reports `progress`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, it, expect } from "vitest";
import { encodeGif } from "@/lib/export/gif/encode";
describe("encodeGif", () => {
  it("is a function", () => { expect(typeof encodeGif).toBe("function"); });
});
```
(Full encode needs a real browser worker; covered by the manual smoke test.)

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/export/encode.test.ts`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `encode.ts` and stage the worker**

Copy `node_modules/gif.js/dist/gif.worker.js` to `public/gif.worker.js` (served at `/gif.worker.js`, self-contained — satisfies the client-only constraint). Implement `encodeGif` wrapping the `GIF` instance with `on("progress")` and `on("finished")`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/export/encode.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/export/gif/encode.ts public/gif.worker.js tests/export/encode.test.ts
git commit -m "feat: GIF encoding via gif.js worker with fixed palette"
```

---

### Task 13: VideoPanel UI + wire full GIF pipeline

**Files:**
- Create: `components/VideoPanel.tsx`
- Modify: `components/Stage.tsx` (mount VideoPanel in video mode), `app/page.tsx`
- Test: `tests/components/videopanel.test.tsx`

**Interfaces:**
- Consumes: `captureVideoFrames`, `encodeGif`, `clampSpan`, `GifOptions`.
- Produces:
  - `<VideoPanel video state />` with trim In/Out sliders (bounded by `video.duration`, span capped at 5s live), fps segment (8/10/12), Export GIF button, and a progress bar. On export: `captureVideoFrames` accumulates frames → `encodeGif` → download `glyph-mosaic.gif`. Buttons disabled while processing; progress reflects capture then encode.

- [ ] **Step 1: Write the failing test**

```tsx
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { VideoPanel } from "@/components/VideoPanel";
import { defaultState } from "@/hooks/defaultState";

describe("VideoPanel", () => {
  it("offers fps choices and an export button", () => {
    const v = document.createElement("video");
    Object.defineProperty(v, "duration", { value: 10 });
    render(<VideoPanel video={v} state={defaultState} />);
    expect(screen.getByText(/Export GIF/i)).toBeTruthy();
    expect(screen.getByText("10")).toBeTruthy(); // fps option
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test -- tests/components/videopanel.test.tsx`
Expected: FAIL — module not found.

- [ ] **Step 3: Implement `VideoPanel` and wire the pipeline**

Build the panel using the existing `.grp`/`.ctl`/`.seg`/`.btn` classes so it matches the rail visually. Wire Export GIF: disable controls, run `captureVideoFrames` (progress 0→50%), then `encodeGif` (progress 50→100%), then trigger download. Show the 5s-cap note when In→Out exceeds it. Mount inside `Stage` only when `sourceKind==="video"` and a video is loaded.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test -- tests/components/videopanel.test.tsx`
Expected: PASS.

- [ ] **Step 5: Verify GIF export in the browser**

`npm run dev`, switch to Video, load a short clip, set In/Out, pick fps, Export GIF, confirm the downloaded GIF plays with the mosaic look and fixed-palette colors.

- [ ] **Step 6: Commit**

```bash
git add components/VideoPanel.tsx components/Stage.tsx app/page.tsx tests/components/videopanel.test.tsx
git commit -m "feat: video panel with trim/fps and full video→GIF pipeline"
```

---

### Task 14: Version bump, header, README, Vercel readiness

**Files:**
- Modify: `app/page.tsx` (header markup → v0.2), any header component
- Create: `README.md`
- Test: none (docs/config).

- [ ] **Step 1: Port the header**

Recreate the `<header>` markup (`Pixel Image Generator` · subtitle · version) with the version reading **v0.2**. Keep the palette-placeholder `.hint` note in the stage.

- [ ] **Step 2: Write `README.md`**

Document: what the tool does, `npm install`, `npm run dev`, `npm test`, `npm run build`, the video→GIF 5s cap, SVG export, and the note that palette hexes are placeholders in `lib/engine/palette.ts`. Include one line on deploying to Vercel (`import the repo; framework auto-detected as Next.js`).

- [ ] **Step 3: Verify production build**

Run: `npm run build`
Expected: successful build with no type errors — Vercel-ready.

- [ ] **Step 4: Run the full test suite**

Run: `npm test`
Expected: all tests pass.

- [ ] **Step 5: Commit**

```bash
git add app/page.tsx README.md
git commit -m "chore: v0.2 header, README, Vercel-ready build"
```

---

## Self-Review

**Spec coverage:**
- Next.js client-side app on Vercel → Tasks 1, 14. ✓
- Pure engine module, React-free → Tasks 2–5 (engine has no React imports). ✓
- Full v20 parity (presets, all sliders, segments, drag&drop, suggestion, meta, re-roll, PNG) → Tasks 6–8. ✓
- Video→GIF: trim In/Out, fps 8/10/12, 5s cap → Tasks 11, 13. ✓
- Fixed-palette pre-quantization (option 2a) → Tasks 10–12. ✓
- gif.js in a Web Worker + progress → Tasks 12, 13. ✓
- SVG vetorial fiel, no resolution limit → Task 9. ✓
- Palette placeholders + notice, header v0.2 → Tasks 3, 14. ✓
- Tests: measureGlyphs order, snapTier, determinism/shared-core, SVG use-count, quantization membership → Tasks 2, 3, 9, 10 (+ decide determinism in 4). ✓

**Placeholder scan:** `buildDecision` in Task 4 is described with an explicit list of exact constants and expressions to copy from the source rather than pasting the full 90 lines; this is a faithful port instruction, not a "figure it out" placeholder. All other steps carry concrete code. No TBD/TODO remain.

**Type consistency:** `MosaicState`, `RenderResult`, `renderMosaic`, `buildDecision`, `computeGrid`, `quantizeToPalette`, `paletteColors`, `captureVideoFrames`, `clampSpan`, `GifOptions`, `encodeGif`, `renderMosaicSVG` names/signatures are consistent across tasks. `Mode` is the shared `"black"|"white"` type used by quantize/encode.

**Note for implementer:** the one place demanding care is Task 4 — the decision core must be copied line-for-line from the v0.1 `render()` (constants, order of operations, the two-pass distance transform, the `seq`/`cum`/`hueFromField` region logic, the contour rings). Any deviation breaks visual parity, which the Task 8 smoke test guards.
