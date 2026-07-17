# Pixel Image Generator

Glyph-halftone renderer. Load an image, video, or your camera, and stamp it with a fixed 8-glyph set colorized by a tiered palette to create a mosaic effect.

## Features

- **Image → Mosaic**: Upload a PNG, JPG, or WebP and render a glyph mosaic on screen in real-time.
- **Video → Live preview + Animated GIF**: Trim in/out points (playback loops inside the trim window), choose frame rate (8, 10, or 12 FPS), with a 5-second cap on duration. Frames are quantized to the fixed palette for crisp, flicker-free animation.
- **Camera → Real-time filter**: Open your webcam and play with every style control as a live mosaic filter. Snapshot with PNG/SVG export.
- **Export PNG**: Save the rendered mosaic as a high-quality PNG.
- **Export SVG**: Export as a vector SVG (no resolution limit) for infinite scaling.

## Getting Started

### Install dependencies

```bash
npm install
```

### Development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

### Build for production

```bash
npm run build
```

Vercel auto-detects this as a Next.js project; just import the repo.

### Run tests

```bash
npm test
```

The suite covers mosaic rendering, SVG export, and palette quantization; the GIF worker pipeline and camera mode are browser-verified.

## Configuration

The palette hexes in `lib/engine/palette.ts` are placeholders. Swap in your exact brand hexes:

```typescript
export const PALETTE: Record<Hue, [string, string, string, string]> = {
  orange: ["#F5540A", "#E88B47", "#B0705A", "#A6431F"],
  // ... swap these 24 hex values for your palette
};
```

Each hue has four tiers (light → dark); the engine selects the closest tier for each glyph based on source luminance.

## Deployment

Import this repo into Vercel. Next.js is auto-detected. The GIF worker (`public/gif.worker.js`) is self-contained and served from the public directory—no CDN required.

## How it works

1. Load an image, a video, or your camera.
2. The render engine:
   - Downsamples the source to a grid of cells.
   - Maps each cell's luminance to a glyph density and a palette hue/tier.
   - Stamps the colorized glyph at each grid position.
3. Export as PNG (canvas) or SVG (vector).
4. For video, trim and export as GIF (5s max, fixed-palette pre-quantization in a Web Worker).

## Notes

- Palette values (hex strings) are placeholders; edit `lib/engine/palette.ts` to match your brand.
- SVG export uses the same render engine as the canvas, so the vector output matches the on-screen mosaic exactly.
- Video GIF export runs in a Web Worker to avoid blocking the UI; progress is shown in the video panel.
- Camera mode never records or uploads anything — frames are rendered locally and the camera is fully released when you switch away.
