import { describe, expect, it } from "vitest";
import { POSE_LANDMARK_INDEX } from "./kneeAlignment";
import {
  ROM_HISTORY_MAX_LENGTH,
  classifyKneeRom,
  computeKneeFlexionRom,
  createRomTrackerState,
  generateSimulatedRomLandmarks,
  updateRomTracker,
} from "./kneeRom";

describe("kneeRom biomechanics engine", () => {
  it("classifies knee flexion ROM bands strictly at boundaries", () => {
    expect(classifyKneeRom(0)).toBe("severely_limited");
    expect(classifyKneeRom(89.9)).toBe("severely_limited");
    expect(classifyKneeRom(90)).toBe("functional_minimal");
    expect(classifyKneeRom(109.9)).toBe("functional_minimal");
    expect(classifyKneeRom(110)).toBe("good_functional");
    expect(classifyKneeRom(124.9)).toBe("good_functional");
    expect(classifyKneeRom(125)).toBe("full");
    expect(classifyKneeRom(140)).toBe("full");
  });

  it("matches generated sagittal landmarks within ±1° from 0° to 140° across aspect ratios", () => {
    const aspectRatios = [1, 16 / 9, 4 / 3, 9 / 16];
    for (const aspectRatio of aspectRatios) {
      for (let targetDeg = 0; targetDeg <= 140; targetDeg += 10) {
        const landmarks = generateSimulatedRomLandmarks(targetDeg, aspectRatio);
        expect(landmarks).toHaveLength(33);
        for (const lm of landmarks) {
          expect(Number.isFinite(lm.x)).toBe(true);
          expect(Number.isFinite(lm.y)).toBe(true);
        }

        const frame = computeKneeFlexionRom(landmarks, { aspectRatio });
        expect(Math.abs(frame.flexionDeg - targetDeg)).toBeLessThanOrEqual(1);
        expect(frame.extensionDeficitDeg).toBe(frame.flexionDeg);
        expect(frame.side).toBe("right");
      }
    }
  });

  it("selects the higher-visibility side automatically when side is 'auto'", () => {
    const landmarks = generateSimulatedRomLandmarks(60, 1);
    landmarks[POSE_LANDMARK_INDEX.LEFT_HIP].visibility = 0.99;
    landmarks[POSE_LANDMARK_INDEX.LEFT_KNEE].visibility = 0.99;
    landmarks[POSE_LANDMARK_INDEX.LEFT_ANKLE].visibility = 0.99;
    landmarks[POSE_LANDMARK_INDEX.RIGHT_HIP].visibility = 0.2;
    landmarks[POSE_LANDMARK_INDEX.RIGHT_KNEE].visibility = 0.2;
    landmarks[POSE_LANDMARK_INDEX.RIGHT_ANKLE].visibility = 0.2;

    const autoFrame = computeKneeFlexionRom(landmarks, { side: "auto" });
    expect(autoFrame.side).toBe("left");

    const explicitRight = computeKneeFlexionRom(landmarks, { side: "right" });
    expect(explicitRight.side).toBe("right");
  });

  it("flags extension lag only strictly between 5° and 45°", () => {
    expect(computeKneeFlexionRom(generateSimulatedRomLandmarks(5)).extensionLagFlag).toBe(
      false
    );
    expect(computeKneeFlexionRom(generateSimulatedRomLandmarks(12)).extensionLagFlag).toBe(
      true
    );
    expect(computeKneeFlexionRom(generateSimulatedRomLandmarks(44)).extensionLagFlag).toBe(
      true
    );
    expect(computeKneeFlexionRom(generateSimulatedRomLandmarks(46)).extensionLagFlag).toBe(
      false
    );
  });

  it("tracks peak, min, active arc, and caps ring buffer history at 60 samples", () => {
    let state = createRomTrackerState("auto");
    const angles = [10, 45, 95, 130, 60];
    for (const deg of angles) {
      const frame = computeKneeFlexionRom(generateSimulatedRomLandmarks(deg));
      state = updateRomTracker(state, frame);
    }

    expect(state.sampleCount).toBe(5);
    expect(state.minFlexionDeg).toBeCloseTo(10, 0);
    expect(state.peakFlexionDeg).toBeCloseTo(130, 0);
    expect(state.currentFlexionDeg).toBeCloseTo(60, 0);
    expect(state.activeArcDeg).toBeCloseTo(120, 0);
    expect(state.history).toHaveLength(5);

    for (let i = 0; i < 70; i += 1) {
      const deg = i % 100;
      state = updateRomTracker(
        state,
        computeKneeFlexionRom(generateSimulatedRomLandmarks(deg))
      );
    }
    expect(state.sampleCount).toBe(75);
    expect(state.history).toHaveLength(ROM_HISTORY_MAX_LENGTH);
  });
});
