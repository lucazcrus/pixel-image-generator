import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { Stage } from "@/components/Stage";

describe("Stage", () => {
  it("shows the drop prompt before an image loads", () => {
    render(
      <Stage
        state={undefined as any}
        setSource={() => {}}
        onResult={() => {}}
        sourceKind="image"
        setSourceKind={() => {}}
      />
    );
    expect(screen.getByText(/Drop an image/i)).toBeTruthy();
  });

  it("shows a click-to-open trigger for the current source kind (image)", () => {
    render(
      <Stage
        state={undefined as any}
        setSource={() => {}}
        onResult={() => {}}
        sourceKind="image"
        setSourceKind={() => {}}
      />
    );
    const trigger = screen.getByRole("button", { name: /open image/i });
    expect(trigger).toBeTruthy();
  });

  it("shows a click-to-open trigger for the current source kind (video)", () => {
    render(
      <Stage
        state={undefined as any}
        setSource={() => {}}
        onResult={() => {}}
        sourceKind="video"
        setSourceKind={() => {}}
      />
    );
    const trigger = screen.getByRole("button", { name: /open video/i });
    expect(trigger).toBeTruthy();
  });

  it("renders a Camera segment button in the source switch", () => {
    render(
      <Stage
        state={undefined as any}
        setSource={() => {}}
        onResult={() => {}}
        sourceKind="image"
        setSourceKind={() => {}}
      />
    );
    const cameraSeg = screen.getByRole("button", { name: /^camera$/i });
    expect(cameraSeg).toBeTruthy();
    expect(cameraSeg.getAttribute("aria-pressed")).toBe("false");
  });

  it("shows a Start camera trigger when source kind is camera", () => {
    // jsdom has no getUserMedia; Stage's startCamera() will reject
    // synchronously via the try/catch since navigator.mediaDevices is
    // undefined, falling back to the "Camera unavailable" drop message —
    // this test only asserts the static markup (segment pressed state +
    // primary button label), not the getUserMedia behavior itself.
    render(
      <Stage
        state={undefined as any}
        setSource={() => {}}
        onResult={() => {}}
        sourceKind="camera"
        setSourceKind={() => {}}
      />
    );
    const cameraSeg = screen.getByRole("button", { name: /^camera$/i });
    expect(cameraSeg.getAttribute("aria-pressed")).toBe("true");
    expect(
      screen.getByRole("button", { name: /start camera|stop camera/i })
    ).toBeTruthy();
  });
});
