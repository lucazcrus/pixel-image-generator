import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { VideoPanel } from "@/components/VideoPanel";
import { defaultState } from "@/hooks/defaultState";

describe("VideoPanel", () => {
  it("offers fps choices and an export button", () => {
    const v = document.createElement("video");
    Object.defineProperty(v, "duration", { value: 10 });
    render(<VideoPanel video={v} state={defaultState} />);
    expect(screen.getByText(/Export GIF/i)).toBeTruthy();
    expect(screen.getByText("10")).toBeTruthy(); // fps option
  });

  it("shows the 5s cap note only when a trim drag requests a span over 5s", () => {
    const v = document.createElement("video");
    Object.defineProperty(v, "duration", { value: 10 });
    render(<VideoPanel video={v} state={defaultState} />);

    expect(screen.queryByText(/Max 5s/i)).toBeNull();

    const [, outSlider] = screen.getAllByRole("slider");
    fireEvent.change(outSlider, { target: { value: "9" } }); // In=0 -> requested span 9s > 5s
    expect(screen.getByText(/Max 5s/i)).toBeTruthy();
    // Stored span is still clamped to the 5s cap.
    expect(screen.getByText("5.00s")).toBeTruthy();
  });
});
