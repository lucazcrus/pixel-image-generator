// Shared render-engine types. Ported from the v0.1 state object `S` in
// glyph-mosaic_20.html (search: "// ---------- State ----------").

export type Mode = "black" | "white";

export interface MosaicState {
  mode: Mode;
  res: number;
  weight: number;
  con: number;
  dropHi: number;
  dropShadow: number;
  alp: number;
  vibrant: number;
  spread: number;
  flow: number;
  sep: number;
  core: number;
  emphasis: number;
  outline: boolean;
  outlineHue: number;
  outlineW: number;
  contour: number;
  expressive: number;
  seed: number;
}

export interface RenderResult {
  cols: number;
  rows: number;
  used: number;
  total: number;
}
