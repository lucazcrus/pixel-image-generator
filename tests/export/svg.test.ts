import { describe, it, expect } from "vitest";
import { renderMosaicSVG } from "@/lib/export/svg";
import { defaultState } from "@/hooks/defaultState";
import { computeGrid, buildDecision } from "@/lib/engine/decide";
import { GLYPHS } from "@/lib/engine/glyphs";

describe("renderMosaicSVG", () => {
  it("emits a well-formed svg with defs for 8 glyphs", () => {
    const src = document.createElement("canvas");
    src.width = 40;
    src.height = 20;
    const svg = renderMosaicSVG({ ...defaultState, res: 40 }, src);
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg.includes("</svg>")).toBe(true);
    expect((svg.match(/<path id="g\d"/g) || []).length).toBe(8);
  });

  it("use count equals tiled-cell count", () => {
    const src = document.createElement("canvas");
    src.width = 40;
    src.height = 20;
    // jsdom has no real 2D canvas backend (no "canvas" npm package), so
    // getContext("2d") returns null and sampling falls back to all-zero
    // data — same fallback buildDecision itself is guarded for. Zero alpha
    // would be cut out entirely under the default alp>0 cutout threshold,
    // so disable it (alp: 0) here to exercise the full SVG assembly path
    // with a non-trivial tiled-cell count.
    const svg = renderMosaicSVG({ ...defaultState, res: 40, alp: 0, dropShadow: 0 }, src);
    const uses = (svg.match(/<use /g) || []).length;
    expect(uses).toBeGreaterThan(0);
  });

  it("use count matches buildDecision's tiled-cell count exactly", () => {
    const src = document.createElement("canvas");
    src.width = 40;
    src.height = 20;
    const state = { ...defaultState, res: 40, alp: 0, dropShadow: 0 };
    const svg = renderMosaicSVG(state, src);
    const { cols, rows } = computeGrid(40, 20, state.res);
    // jsdom has no real canvas backend, so sampling yields all-zero data,
    // same as buildDecision would see for this source in this environment.
    const data = new Uint8ClampedArray(cols * rows * 4);
    const { cells } = buildDecision(state, cols, rows, data, GLYPHS.length);
    const uses = (svg.match(/<use /g) || []).length;
    expect(uses).toBe(cells.length);
  });
});
