import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { VideoPanel } from "@/components/VideoPanel";
import { defaultState } from "@/hooks/defaultState";
import { MP4_UNSUPPORTED_MESSAGE } from "@/lib/export/mp4/encode";

function mount(duration = 40) {
  const v = document.createElement("video");
  Object.defineProperty(v, "duration", { value: duration });
  render(<VideoPanel video={v} state={defaultState} />);
  return v;
}

describe("VideoPanel", () => {
  it("offers fps choices and an export button", () => {
    mount(10);
    expect(screen.getByText(/Export GIF/i)).toBeTruthy();
    expect(screen.getByText("10")).toBeTruthy(); // fps option
  });

  it("shows the 5s cap note only when a trim drag requests a span over 5s", () => {
    mount(10);

    expect(screen.queryByText(/Max 5s/i)).toBeNull();

    const [, outSlider] = screen.getAllByRole("slider");
    fireEvent.change(outSlider, { target: { value: "9" } }); // In=0 -> requested span 9s > 5s
    expect(screen.getByText(/Max 5s/i)).toBeTruthy();
    // Stored span is still clamped to the 5s cap.
    expect(screen.getByText("5.00s")).toBeTruthy();
  });

  it("switching to MP4 swaps fps options, cap copy, and button label", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "MP4" }));

    expect(screen.getByText(/Export MP4/i)).toBeTruthy();
    expect(screen.getByText("24")).toBeTruthy(); // mp4 fps option
    expect(screen.queryByText("8")).toBeNull(); // gif fps options gone

    const [, outSlider] = screen.getAllByRole("slider");
    fireEvent.change(outSlider, { target: { value: "35" } }); // span 35s > 30s
    expect(screen.getByText(/Max 30s per MP4/i)).toBeTruthy();
    expect(screen.getByText("30.00s")).toBeTruthy(); // clamped to MP4 cap
  });

  it("switching back to GIF re-clamps the trim window to 5s", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "MP4" }));
    const [, outSlider] = screen.getAllByRole("slider");
    fireEvent.change(outSlider, { target: { value: "20" } }); // valid 20s MP4 span
    expect(screen.getByText("20.00s")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "GIF" }));
    expect(screen.getByText("5.00s")).toBeTruthy(); // re-clamped to GIF cap
    expect(screen.getByText(/Export GIF/i)).toBeTruthy();
  });

  it("shows the unsupported message when exporting MP4 without WebCodecs", () => {
    mount();
    fireEvent.click(screen.getByRole("button", { name: "MP4" }));
    fireEvent.click(screen.getByRole("button", { name: /Export MP4/i }));
    // jsdom has no VideoEncoder, so the panel must refuse with the message
    // rather than start an export.
    expect(screen.getByText(MP4_UNSUPPORTED_MESSAGE)).toBeTruthy();
  });
});
