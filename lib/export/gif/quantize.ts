import { PALETTE, HUES } from "@/lib/engine/palette";
import type { Mode } from "@/lib/engine/types";

/**
 * Parse a hex color string to RGB tuple.
 */
function hexToRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace("#", "");
  const r = parseInt(cleaned.substring(0, 2), 16);
  const g = parseInt(cleaned.substring(2, 4), 16);
  const b = parseInt(cleaned.substring(4, 6), 16);
  return [r, g, b];
}

/**
 * Get the full fixed GIF palette: all PALETTE[hue][tier] colors (24 colors)
 * + background (black or white per mode) + glyph ink (#000).
 * Duplicates are removed.
 */
export function paletteColors(mode: Mode): [number, number, number][] {
  const colors: Set<string> = new Set();
  const rgbArray: [number, number, number][] = [];

  // Add all palette colors (6 hues × 4 tiers = 24)
  for (const hue of HUES) {
    for (const hex of PALETTE[hue]) {
      const rgb = hexToRgb(hex);
      const key = `${rgb[0]},${rgb[1]},${rgb[2]}`;
      if (!colors.has(key)) {
        colors.add(key);
        rgbArray.push(rgb);
      }
    }
  }

  // Add background color (black or white)
  const bgColor: [number, number, number] = mode === "black" ? [0, 0, 0] : [255, 255, 255];
  const bgKey = `${bgColor[0]},${bgColor[1]},${bgColor[2]}`;
  if (!colors.has(bgKey)) {
    colors.add(bgKey);
    rgbArray.push(bgColor);
  }

  // Add glyph ink (#000 = black)
  const inkColor: [number, number, number] = [0, 0, 0];
  const inkKey = `${inkColor[0]},${inkColor[1]},${inkColor[2]}`;
  if (!colors.has(inkKey)) {
    colors.add(inkKey);
    rgbArray.push(inkColor);
  }

  return rgbArray;
}

/**
 * Snap each opaque pixel in an ImageData to the nearest palette color
 * by squared Euclidean RGB distance. Leaves fully-transparent pixels unchanged.
 * Modifies the ImageData in place.
 */
export function quantizeToPalette(img: ImageData, mode: Mode): void {
  const palette = paletteColors(mode);
  const data = img.data;

  // Process each pixel (RGBA format)
  for (let i = 0; i < data.length; i += 4) {
    const alpha = data[i + 3];

    // Skip fully-transparent pixels
    if (alpha === 0) {
      continue;
    }

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];

    // Find nearest palette color
    let minDist = Infinity;
    let bestColor = palette[0];

    for (const [pr, pg, pb] of palette) {
      const dr = pr - r;
      const dg = pg - g;
      const db = pb - b;
      const dist = dr * dr + dg * dg + db * db;

      if (dist < minDist) {
        minDist = dist;
        bestColor = [pr, pg, pb];
      }
    }

    // Overwrite pixel with nearest palette color
    data[i] = bestColor[0];
    data[i + 1] = bestColor[1];
    data[i + 2] = bestColor[2];
  }
}
