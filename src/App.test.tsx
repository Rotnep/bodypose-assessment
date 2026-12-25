import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import App from "./App";
import { VISIT_HISTORY_STORAGE_KEY } from "./data/visitHistory";

describe("App interactive demo workflows", () => {
  beforeEach(() => {
    try {
      localStorage.clear();
    } catch {
      // Ignore storage failures in restricted environments.
    }
  });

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

  it("classifies Sagittal Recurvatum preset and displays clinical implications", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Genu Recurvatum" }));
    expect(screen.getByTestId("primary-deformity-heading")).toHaveTextContent(
      /Genu Recurvatum/i
    );
    expect(screen.getByTestId("clinical-implications-card")).toBeInTheDocument();
  });

  it("restores exact original angle readout after nudging pin-right-knee and clicking Reset Pins", () => {
    render(<App />);
    const rightCardBefore = screen.getByTestId("leg-card-right").textContent;
    const rightKneePin = screen.getByTestId("pin-right-knee");

    fireEvent.keyDown(rightKneePin, { key: "ArrowLeft", shiftKey: true });
    expect(screen.getByTestId("leg-card-right").textContent).not.toBe(
      rightCardBefore
    );

    fireEvent.click(screen.getByRole("button", { name: /Reset Pins/i }));
    expect(screen.getByTestId("leg-card-right").textContent).toBe(
      rightCardBefore
    );
  });

  it("builds a Multi-View Session with Anterior and Sagittal views reflected in PT JSON preview", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Save Anterior/i }));

    fireEvent.click(screen.getByRole("button", { name: "Flexion Contracture" }));
    fireEvent.click(screen.getByRole("button", { name: /Save Sagittal/i }));

    fireEvent.click(screen.getByRole("button", { name: /Preview Payload/i }));
    const parsed = JSON.parse(
      screen.getByTestId("pt-json-preview").textContent ?? "{}"
    );
    expect(parsed.session_views).toMatchObject({
      anterior_captured: true,
      sagittal_captured: true,
    });
  });

  it("saves a Visit Snapshot to localStorage and renders visit-delta-badges when selected", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Save Visit/i }));

    const storedRaw = localStorage.getItem(VISIT_HISTORY_STORAGE_KEY);
    expect(storedRaw).toBeTruthy();
    const stored = JSON.parse(storedRaw ?? "[]") as Array<{ id: string }>;
    expect(stored).toHaveLength(1);

    const select = screen.getByRole("combobox", {
      name: /Compare With/i,
    }) as HTMLSelectElement;
    fireEvent.change(select, { target: { value: stored[0].id } });

    expect(screen.getByTestId("visit-delta-badges")).toBeInTheDocument();
  });

  it("switches to ROM Goniometer, adjusts rom-flexion-slider, records AROM, and keeps EN Thai-free", () => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /ROM Goniometer/i }));

    const slider = document.getElementById("rom-flexion-slider") as HTMLInputElement;
    expect(slider).toBeInTheDocument();
    fireEvent.change(slider, { target: { value: "98" } });
    expect(screen.getByTestId("rom-live-angle")).toHaveTextContent(/98/);

    fireEvent.click(screen.getByRole("button", { name: /Record AROM/i }));
    expect(container.textContent).not.toMatch(/[\u0E00-\u0E7F]/);

    // Alignment nav button displays attached session badge count
    expect(screen.getByTestId("alignment-session-badge")).toHaveTextContent("1");
  });

  it("switches to Dynamic Functional Tests and inspects 30s Chair Stand and Dynamic Valgus views with zero Thai in EN mode", () => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /Functional Tests/i }));

    expect(screen.getByTestId("dyn-chair-reps")).toBeInTheDocument();
    expect(container.textContent).not.toMatch(/[\u0E00-\u0E7F]/);

    const valgusBtn = document.getElementById("btn-dyn-test-valgus");
    expect(valgusBtn).toBeInTheDocument();
    fireEvent.click(valgusBtn!);

    expect(screen.getByText(/Right FPPA/i)).toBeInTheDocument();
    expect(screen.getByText(/Left FPPA/i)).toBeInTheDocument();
    expect(screen.getAllByText(/Pelvic Drop/i).length).toBeGreaterThanOrEqual(1);
    expect(container.textContent).not.toMatch(/[\u0E00-\u0E7F]/);
  });

  it("switches to AI Exercise Coach, toggles form error injection, keeps EN Thai-free, and translates cleanly to TH", () => {
    const { container } = render(<App />);
    fireEvent.click(screen.getByRole("button", { name: /AI Coach/i }));

    const errorBtn = document.getElementById("btn-coach-inject-error");
    expect(errorBtn).toBeInTheDocument();
    const beforeLabel = errorBtn!.textContent;
    fireEvent.click(errorBtn!);
    expect(errorBtn!.textContent).not.toBe(beforeLabel);
    expect(container.textContent).not.toMatch(/[\u0E00-\u0E7F]/);

    fireEvent.click(screen.getByRole("button", { name: "TH" }));
    expect(container.textContent).toMatch(/[\u0E00-\u0E7F]/);
  });
});
