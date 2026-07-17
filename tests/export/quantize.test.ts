import { describe, it, expect, beforeAll } from "vitest";
import { quantizeToPalette, paletteColors } from "@/lib/export/gif/quantize";

// Polyfill ImageData for jsdom if needed
let ImageDataConstructor: typeof ImageData;
beforeAll(() => {
  if (typeof ImageData !== "undefined") {
    ImageDataConstructor = ImageData;
  } else {
    // Create a minimal ImageData polyfill for jsdom
    ImageDataConstructor = class ImageData {
      data: Uint8ClampedArray;
      width: number;
      height: number;
      constructor(data: Uint8ClampedArray | number, width: number, height?: number) {
        if (typeof data === "number") {
          this.width = width;
          this.height = height || width;
          this.data = new Uint8ClampedArray(this.width * this.height * 4);
        } else {
          this.data = data;
          this.width = width;
          this.height = height || Math.ceil(data.length / (width * 4));
        }
      }
    } as any;
  }
});

function px(r: number, g: number, b: number) {
  const d = new Uint8ClampedArray([r, g, b, 255]);
  return new ImageDataConstructor(d, 1, 1);
}

describe("quantizeToPalette", () => {
  it("snaps an off-palette pixel to a palette member", () => {
    const pal = paletteColors("black");
    const im = px(246, 84, 11); // near orange bright #F5540A = (245,84,10)
    quantizeToPalette(im, "black");
    const out: [number, number, number] = [im.data[0], im.data[1], im.data[2]];
    expect(pal.some((c) => c[0] === out[0] && c[1] === out[1] && c[2] === out[2])).toBe(true);
  });

  it("leaves fully-transparent pixels untouched", () => {
    const d = new Uint8ClampedArray([246, 84, 11, 0]);
    const im = new ImageDataConstructor(d, 1, 1);
    const originalR = im.data[0];
    const originalG = im.data[1];
    const originalB = im.data[2];
    quantizeToPalette(im, "black");
    expect(im.data[0]).toBe(originalR);
    expect(im.data[1]).toBe(originalG);
    expect(im.data[2]).toBe(originalB);
  });
});
