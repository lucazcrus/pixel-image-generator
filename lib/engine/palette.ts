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
