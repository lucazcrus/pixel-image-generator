// Default mosaic state. Ported verbatim from the `S` object in
// glyph-mosaic_20.html (search: "// ---------- State ----------").

import { MosaicState } from "@/lib/engine/types";

export const defaultState: MosaicState = {
  mode: "black",
  res: 96,
  // NOTE: v0.1's `S` literal has weight:1.2, but the static HTML slider
  // value="1.25" (line ~141) overwrites S.weight on load via slider()'s
  // upd() (lines 532-537), so 1.25 is v0.1's true runtime default.
  weight: 1.25,
  con: 1.2,
  dropHi: 0.15,
  dropShadow: 0.3,
  alp: 0.5,
  vibrant: 0.6,
  spread: 0.8,
  flow: 0.9,
  sep: 0.7,
  core: 0.0,
  emphasis: 0.55,
  outline: false,
  outlineHue: 0.0,
  outlineW: 1,
  contour: 0.75,
  expressive: 0.4,
  seed: 1234,
};
