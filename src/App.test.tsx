import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import App from "./App";

describe("App interactive demo workflows", () => {
  it("renders Demo Presets by default with zero Thai characters in EN mode", () => {
    const { container } = render(<App />);
    expect(screen.getByTestId("primary-deformity-heading")).toHaveTextContent(
      /Genu Varus/i
    );
    expect(container.textContent).not.toMatch(/[\u0E00-\u0E7F]/);
  });

  it("switches presets cleanly including Valgus, Asymmetric Varus + Pelvic Tilt, and Sagittal Flexion Contracture", () => {
    render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "Genu Valgus" }));
    expect(screen.getByTestId("primary-deformity-heading")).toHaveTextContent(
      /Genu Valgus/i
    );

    fireEvent.click(screen.getByRole("button", { name: "Asymmetric + Tilt" }));
    expect(screen.getByTestId("pelvic-tilt-card")).toHaveTextContent(
      /Asymmetry cue/i
    );

    fireEvent.click(screen.getByRole("button", { name: "Flexion Contracture" }));
    expect(screen.getByTestId("primary-deformity-heading")).toHaveTextContent(
      /Flexion Contracture/i
    );
    expect(screen.getByTestId("sagittal-profile-card")).toBeInTheDocument();
  });

  it("toggles EN/TH languages and Dark/Light theme switcher", () => {
    const { container } = render(<App />);

    fireEvent.click(screen.getByRole("button", { name: "TH" }));
    expect(container.textContent).toMatch(/[\u0E00-\u0E7F]/);
    expect(screen.getByTestId("primary-deformity-heading")).toHaveTextContent(
      /เข่าโก่ง/
    );

    fireEvent.click(screen.getByRole("button", { name: "EN" }));
    expect(container.textContent).not.toMatch(/[\u0E00-\u0E7F]/);

    fireEvent.click(screen.getByRole("button", { name: "Dark" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    fireEvent.click(screen.getByRole("button", { name: "Light" }));
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("enables bony calibration pins and updates Q-angle source to Calibrated Landmarks on keyboard nudge", () => {
    render(<App />);

    expect(screen.getByTestId("leg-card-right-q-source")).toHaveTextContent(
      /Estimated Pose/i
    );

    fireEvent.click(screen.getByRole("button", { name: /Calibrate Bony Pins/i }));
    const rightAsis = screen.getByTestId("pin-right-asis");
    const beforeValue = screen.getByTestId("leg-card-right-q-value").textContent;

    fireEvent.keyDown(rightAsis, { key: "ArrowLeft", shiftKey: true });

    expect(screen.getByTestId("leg-card-right-q-source")).toHaveTextContent(
      /Calibrated Landmarks/i
    );
    const afterValue = screen.getByTestId("leg-card-right-q-value").textContent;
    expect(afterValue).not.toBe(beforeValue);
  });

  it("previews PTBaselineAssessment-compatible JSON export", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Preview Payload/i }));
    const jsonText = screen.getByTestId("pt-json-preview").textContent ?? "";
    const parsed = JSON.parse(jsonText);
    expect(parsed.pt_deformity).toBe("varus");
    expect(["mild", "moderate", "severe"]).toContain(parsed.pt_deformity_severity);
    expect(typeof parsed.pt_deformity_note).toBe("string");
    expect(parsed.left.side).toBe("left");
    expect(parsed.right.side).toBe("right");
  });

  it("shows Normal Q-angle for the Normal preset and awaiting state when switching to Upload Photo", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Normal" }));
    expect(screen.getByTestId("primary-deformity-heading")).toHaveTextContent(
      /Neutral/i
    );
    expect(screen.getByTestId("leg-card-right")).toHaveTextContent(/Normal/i);

    fireEvent.click(screen.getByRole("tab", { name: /Upload Photo/i }));
    expect(screen.getByText(/Awaiting Pose Capture/i)).toBeInTheDocument();
  });
});
