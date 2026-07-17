// Minimal type declaration for gif.js, which ships no bundled TS types.
// Covers only the surface used by lib/export/gif/encode.ts.
declare module "gif.js" {
  export interface GIFOptions {
    workers?: number;
    quality?: number;
    workerScript?: string;
    width?: number;
    height?: number;
    background?: string;
    transparent?: string | null;
    repeat?: number;
    dither?: boolean | string;
  }

  export interface GIFAddFrameOptions {
    delay?: number;
    copy?: boolean;
    dispose?: number;
  }

  export default class GIF {
    constructor(options?: GIFOptions);
    addFrame(
      imageElement:
        | CanvasImageSource
        | ImageData
        | CanvasRenderingContext2D,
      options?: GIFAddFrameOptions
    ): void;
    on(event: "progress", callback: (progress: number) => void): void;
    on(event: "finished", callback: (blob: Blob) => void): void;
    on(event: "error", callback: (error: unknown) => void): void;
    on(event: string, callback: (...args: unknown[]) => void): void;
    render(): void;
  }
}
