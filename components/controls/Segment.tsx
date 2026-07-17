// Generic 2+ option segmented control. Ported from `segment(id,key)` in
// glyph-mosaic_20.html (search: "function segment(id,key)"): a `.seg` group of
// buttons, one carrying `aria-pressed="true"`, clicking another flips it.

"use client";

interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentProps<T extends string> {
  label: string;
  options: SegmentOption<T>[];
  value: T;
  onChange: (v: T) => void;
  ariaLabel: string;
}

export function Segment<T extends string>({
  label,
  options,
  value,
  onChange,
  ariaLabel,
}: SegmentProps<T>) {
  return (
    <div className="grp">
      <div className="lbl">{label}</div>
      <div className="seg" role="group" aria-label={ariaLabel}>
        {options.map((opt) => (
          <button
            key={opt.value}
            type="button"
            aria-pressed={opt.value === value}
            onClick={() => onChange(opt.value)}
          >
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  );
}
