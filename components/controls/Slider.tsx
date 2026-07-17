// Generic labeled range control. Ported from the `slider(id, key, fmt)` wiring
// in glyph-mosaic_20.html (search: "function slider(id,key,fmt)"): each control
// is a `.ctl` div with a `.row` (label + formatted `.val`) above an
// `<input type="range">`.

"use client";

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  format: (v: number) => string;
  onChange: (v: number) => void;
}

export function Slider({
  label,
  value,
  min,
  max,
  step,
  format,
  onChange,
}: SliderProps) {
  return (
    <div className="ctl">
      <div className="row">
        <span>{label}</span>
        <span className="val">{format(value)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
      />
    </div>
  );
}
