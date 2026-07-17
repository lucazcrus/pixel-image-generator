import { describe, it, expect } from "vitest";
import { encodeGif } from "@/lib/export/gif/encode";

describe("encodeGif", () => {
  it("is a function", () => {
    expect(typeof encodeGif).toBe("function");
  });
});
