// Labeled checkbox. Ported from the `<label class="chk">` markup in
// glyph-mosaic_20.html (search: 'id="outline"'): a custom-styled checkbox
// (styling lives in globals.css under `.chk`).

"use client";

interface CheckboxProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function Checkbox({ label, checked, onChange }: CheckboxProps) {
  return (
    <label className="chk">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}
