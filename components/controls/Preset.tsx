// Style-preset segmented group. Ported from the `<div class="seg presets">`
// markup and `applyPreset`/presetBox click handler in glyph-mosaic_20.html
// (search: "id=\"presets\"" and "function applyPreset(name)"). The `.suggest`
// line and `.suggested` button highlight are ported from `suggestFromImage`
// (search: "function suggestFromImage") — Stage computes the suggestion
// (alpha-fraction heuristic) and passes it down as `suggested`/`suggestText`
// props, since Stage owns the loaded image/video and Preset/ControlRail do
// not.

"use client";

interface PresetOption<T extends string> {
  value: T;
  label: string;
}

interface PresetProps<T extends string> {
  options: PresetOption<T>[];
  active: T | null;
  onSelect: (v: T) => void;
  suggested?: T | null;
  suggestText?: string;
}

export function Preset<T extends string>({
  options,
  active,
  onSelect,
  suggested,
  suggestText,
}: PresetProps<T>) {
  return (
    <div className="grp">
      <div className="lbl">Style</div>
      <div className="seg presets" role="group" aria-label="Style preset">
        {options.map((opt) => {
          const classes = [
            opt.value === active ? "active" : null,
            opt.value === suggested ? "suggested" : null,
          ]
            .filter(Boolean)
            .join(" ");
          return (
            <button
              key={opt.value}
              type="button"
              className={classes || undefined}
              onClick={() => onSelect(opt.value)}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
      <div className="suggest">{suggestText}</div>
    </div>
  );
}
