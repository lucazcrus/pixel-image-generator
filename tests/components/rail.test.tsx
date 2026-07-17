import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { ControlRail } from "@/components/ControlRail";
import { defaultState } from "@/hooks/defaultState";

describe("ControlRail", () => {
  it("renders all four style presets", () => {
    render(
      <ControlRail
        state={defaultState}
        set={() => {}}
        applyPreset={() => {}}
        activePreset={null}
        reseed={() => {}}
        onExportPng={() => {}}
        onExportSvg={() => {}}
        meta={null}
      />
    );
    for (const p of ["Illustration", "Pattern", "Controlled", "Expressive"]) {
      expect(screen.getByText(p)).toBeTruthy();
    }
  });

  it("marks the matching preset button active when activePreset is set, and none otherwise", () => {
    const { rerender } = render(
      <ControlRail
        state={defaultState}
        set={() => {}}
        applyPreset={() => {}}
        activePreset={null}
        reseed={() => {}}
        onExportPng={() => {}}
        onExportSvg={() => {}}
        meta={null}
      />
    );
    for (const p of ["Illustration", "Pattern", "Controlled", "Expressive"]) {
      expect(screen.getByText(p).closest("button")).not.toHaveClass("active");
    }

    rerender(
      <ControlRail
        state={defaultState}
        set={() => {}}
        applyPreset={() => {}}
        activePreset="pattern"
        reseed={() => {}}
        onExportPng={() => {}}
        onExportSvg={() => {}}
        meta={null}
      />
    );
    expect(screen.getByText("Pattern").closest("button")).toHaveClass(
      "active"
    );
    expect(screen.getByText("Illustration").closest("button")).not.toHaveClass(
      "active"
    );
  });
});
