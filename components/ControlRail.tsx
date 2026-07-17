// Control rail: presets, composite mode, grid/tone/color sliders, outline
// sub-group, and export buttons. Ported verbatim (labels/ranges/steps/value
// formatters) from the `<aside class="rail">` markup and the `slider()`
// wiring + label formatters in glyph-mosaic_20.html
// (search: '<aside class="rail">' around line 106, and "function slider(id"
// around line 532). Markup mirrors the original structure 1:1 so the ported
// `globals.css` styles it unchanged.

"use client";

import { MosaicState, RenderResult } from "@/lib/engine/types";
import { PresetName } from "@/hooks/useMosaicState";
import { Slider } from "./controls/Slider";
import { Segment } from "./controls/Segment";
import { Preset } from "./controls/Preset";
import { Checkbox } from "./controls/Checkbox";

// Ported verbatim from glyph-mosaic_20.html (search: "const hueName").
const hueName = (v: number) =>
  ["Orange", "Yellow", "Green", "Blue", "Purple", "Pink"][Math.round(v * 6) % 6];

// Ported verbatim from glyph-mosaic_20.html (search: "const exLabel").
const exLabel = (v: number) => {
  const n = Math.round(3 + v * 3);
  return v < 0.04 ? "3 colors" : n + " colors";
};

const fmt2 = (v: number) => v.toFixed(2);

const PRESET_OPTIONS: { value: PresetName; label: string }[] = [
  { value: "illustration", label: "Illustration" },
  { value: "pattern", label: "Pattern" },
  { value: "controlled", label: "Controlled" },
  { value: "expressive", label: "Expressive" },
];

export interface ControlRailProps {
  state: MosaicState;
  set: <K extends keyof MosaicState>(key: K, value: MosaicState[K]) => void;
  applyPreset: (name: PresetName) => void;
  activePreset: PresetName | null;
  reseed: () => void;
  onExportPng: () => void;
  onExportSvg: () => void;
  meta: RenderResult | null;
  suggestedPreset?: PresetName | null;
  suggestText?: string;
}

export function ControlRail({
  state,
  set,
  applyPreset,
  activePreset,
  reseed,
  onExportPng,
  onExportSvg,
  meta,
  suggestedPreset,
  suggestText,
}: ControlRailProps) {
  return (
    <aside className="rail">
      <h1>
        Still
        <span>Renderer</span>
      </h1>

      <Preset
        options={PRESET_OPTIONS}
        active={activePreset}
        onSelect={applyPreset}
        suggested={suggestedPreset}
        suggestText={suggestText}
      />

      <Segment
        label="Composite"
        ariaLabel="Composite mode"
        value={state.mode}
        onChange={(v) => set("mode", v)}
        options={[
          { value: "black", label: "On black" },
          { value: "white", label: "On white" },
        ]}
      />

      <div className="grp">
        <div className="lbl">Grid</div>
        <Slider
          label="Resolution"
          value={state.res}
          min={24}
          max={180}
          step={4}
          format={(v) => String(v)}
          onChange={(v) => set("res", v)}
        />
        <Slider
          label="Mark weight"
          value={state.weight}
          min={0.8}
          max={1.8}
          step={0.05}
          format={fmt2}
          onChange={(v) => set("weight", v)}
        />
      </div>

      <div className="grp">
        <div className="lbl">Tone</div>
        <Slider
          label="Contrast"
          value={state.con}
          min={0.3}
          max={2.5}
          step={0.05}
          format={fmt2}
          onChange={(v) => set("con", v)}
        />
        <Slider
          label="Drop highlights"
          value={state.dropHi}
          min={0}
          max={0.6}
          step={0.01}
          format={fmt2}
          onChange={(v) => set("dropHi", v)}
        />
        <Slider
          label="Drop shadows"
          value={state.dropShadow}
          min={0}
          max={0.7}
          step={0.01}
          format={fmt2}
          onChange={(v) => set("dropShadow", v)}
        />
        <Slider
          label="Cutout sensitivity"
          value={state.alp}
          min={0}
          max={1}
          step={0.02}
          format={fmt2}
          onChange={(v) => set("alp", v)}
        />
      </div>

      <div className="grp">
        <div className="lbl">Color</div>
        <Slider
          label="Vibrant"
          value={state.vibrant}
          min={0}
          max={1}
          step={0.02}
          format={fmt2}
          onChange={(v) => set("vibrant", v)}
        />
        <Slider
          label="Tonal spread"
          value={state.spread}
          min={0}
          max={1}
          step={0.02}
          format={fmt2}
          onChange={(v) => set("spread", v)}
        />
        <Slider
          label="Color flow"
          value={state.flow}
          min={0}
          max={1}
          step={0.02}
          format={fmt2}
          onChange={(v) => set("flow", v)}
        />
        <Slider
          label="Color separation"
          value={state.sep}
          min={0}
          max={1}
          step={0.02}
          format={fmt2}
          onChange={(v) => set("sep", v)}
        />
        <Slider
          label="Core color"
          value={state.core}
          min={0}
          max={1}
          step={0.01}
          format={hueName}
          onChange={(v) => set("core", v)}
        />
        <Slider
          label="Core emphasis"
          value={state.emphasis}
          min={0}
          max={1}
          step={0.02}
          format={fmt2}
          onChange={(v) => set("emphasis", v)}
        />
        <Slider
          label="Expressive range"
          value={state.expressive}
          min={0}
          max={1}
          step={0.02}
          format={exLabel}
          onChange={(v) => set("expressive", v)}
        />

        <div className="ctl">
          <Checkbox
            label="Trace outline"
            checked={state.outline}
            onChange={(v) => set("outline", v)}
          />
          <div className={state.outline ? "sub on" : "sub"}>
            <Slider
              label="Outline color"
              value={state.outlineHue}
              min={0}
              max={1}
              step={0.01}
              format={hueName}
              onChange={(v) => set("outlineHue", v)}
            />
            <Slider
              label="Outline width"
              value={state.outlineW}
              min={1}
              max={4}
              step={1}
              format={(v) => String(Math.round(v))}
              onChange={(v) => set("outlineW", v)}
            />
            <Slider
              label="Contour flow"
              value={state.contour}
              min={0}
              max={1}
              step={0.02}
              format={fmt2}
              onChange={(v) => set("contour", v)}
            />
          </div>
        </div>
      </div>

      <div className="btns">
        <button className="btn" id="reseed" type="button" onClick={reseed}>
          Re-roll color
        </button>
        <button className="btn" id="save" type="button" onClick={onExportPng}>
          Export PNG
        </button>
        <button
          className="btn"
          id="saveSvg"
          type="button"
          onClick={onExportSvg}
        >
          Export SVG
        </button>
      </div>

      <div className="meta" id="meta">
        {meta ? (
          <>
            <span>
              <b>
                {meta.cols} × {meta.rows}
              </b>{" "}
              cells
            </span>
            <span>
              <b>{meta.used.toLocaleString()}</b> glyphs stamped
            </span>
            <span>
              <b>
                {meta.total ? Math.round((100 * meta.used) / meta.total) : 0}%
              </b>{" "}
              fill density
            </span>
          </>
        ) : (
          <span>
            <b>No image loaded</b>
          </span>
        )}
      </div>
    </aside>
  );
}
