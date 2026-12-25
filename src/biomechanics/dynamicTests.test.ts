import { describe, expect, it } from "vitest";
import {
  createChairStandState,
  createDynamicValgusState,
  finalizeChairStandTest,
  finalizeDynamicValgusTest,
  generateChairStandFrame,
  generateMiniSquatFrame,
  getChairStandNormativeBand,
  stepChairStandFrame,
  stepDynamicValgusFrame,
} from "./dynamicTests";
import { POSE_LANDMARK_INDEX } from "./kneeAlignment";

describe("dynamicTests biomechanics engine", () => {
  it("evaluates Jones & Rikli / CDC 30s-CST normative bands accurately", () => {
    expect(getChairStandNormativeBand(14, 55, "male")).toEqual({
      ageBand: "<60",
      min: 15,
      max: 22,
      classification: "below_average",
    });
    expect(getChairStandNormativeBand(18, 55, "male").classification).toBe("average");
    expect(getChairStandNormativeBand(21, 55, "female").classification).toBe(
      "above_average"
    );

    expect(getChairStandNormativeBand(14, 62, "male")).toMatchObject({
      ageBand: "60-64",
      min: 14,
      max: 19,
      classification: "average",
    });
    expect(getChairStandNormativeBand(12, 62, "female").min).toBe(12);
    expect(getChairStandNormativeBand(17, 62, "female").max).toBe(17);

    expect(getChairStandNormativeBand(12, 67, "male")).toMatchObject({
      ageBand: "65-69",
      min: 12,
      max: 18,
    });
    expect(getChairStandNormativeBand(11, 67, "female")).toMatchObject({
      ageBand: "65-69",
      min: 11,
      max: 16,
    });

    expect(getChairStandNormativeBand(12, 72, "male")).toMatchObject({
      ageBand: "70-74",
      min: 12,
      max: 17,
    });
    expect(getChairStandNormativeBand(10, 72, "female")).toMatchObject({
      ageBand: "70-74",
      min: 10,
      max: 15,
    });

    expect(getChairStandNormativeBand(11, 77, "male")).toMatchObject({
      ageBand: "75-79",
      min: 11,
      max: 17,
    });
    expect(getChairStandNormativeBand(10, 77, "female")).toMatchObject({
      ageBand: "75-79",
      min: 10,
      max: 15,
    });

    expect(getChairStandNormativeBand(10, 84, "male")).toMatchObject({
      ageBand: "80+",
      min: 10,
      max: 15,
    });
    expect(getChairStandNormativeBand(9, 84, "female")).toMatchObject({
      ageBand: "80+",
      min: 9,
      max: 14,
    });
  });

  it("counts healthy and weak_quad chair stand cycles over 10s with expected biomechanics", () => {
    let healthyState = createChairStandState();
    let weakState = createChairStandState();

    for (let ms = 0; ms <= 10000; ms += 50) {
      const tSec = ms / 1000;
      healthyState = stepChairStandFrame(
        healthyState,
        generateChairStandFrame(tSec, "healthy"),
        ms,
        { durationLimitSec: 10 }
      );
      weakState = stepChairStandFrame(
        weakState,
        generateChairStandFrame(tSec, "weak_quad"),
        ms,
        { durationLimitSec: 10 }
      );
    }

    expect(healthyState.isComplete).toBe(true);
    expect(healthyState.reps).toBe(5);
    expect(healthyState.peakTrunkLeanDeg).toBeGreaterThanOrEqual(12);
    expect(healthyState.peakTrunkLeanDeg).toBeLessThanOrEqual(16);
    expect(healthyState.peakHipShiftAsymmetryPct).toBeLessThan(5);
    expect(healthyState.repDurationsSec.length).toBe(5);
    expect(healthyState.descentDurationsSec.length).toBe(5);

    expect(weakState.isComplete).toBe(true);
    expect(weakState.reps).toBeGreaterThanOrEqual(2);
    expect(weakState.reps).toBeLessThan(healthyState.reps);
    expect(weakState.peakTrunkLeanDeg).toBeGreaterThanOrEqual(30);
    expect(weakState.peakHipShiftAsymmetryPct).toBeGreaterThan(15);

    const healthySummary = finalizeChairStandTest(healthyState, 72, "female");
    expect(healthySummary.normative.ageBand).toBe("70-74");
    expect(healthySummary.reps).toBe(5);
    expect(healthySummary.avgRepDurationSec).toBeGreaterThan(1.0);
    expect(healthySummary.avgRepDurationSec).toBeLessThan(2.2);

    const weakSummary = finalizeChairStandTest(weakState, 72, "male");
    expect(weakSummary.quadWeaknessCue).toBe(true);
    expect(weakSummary.normative.classification).toBe("below_average");
    expect(weakSummary.avgRepDurationSec).toBeGreaterThan(
      healthySummary.avgRepDurationSec
    );
  });

  it("resists jitter around seated/standing thresholds without double-counting reps", () => {
    let state = createChairStandState();
    const makePoseWithFlex = (flexDeg: number) => {
      const lms = generateChairStandFrame(0, "healthy");
      const halfRad = ((flexDeg / 2) * Math.PI) / 180;
      const seg = 0.24;
      const rAnkle = { x: 0.39, y: 0.86 };
      const lAnkle = { x: 0.61, y: 0.86 };
      const rKnee = {
        x: rAnkle.x - seg * Math.sin(halfRad),
        y: rAnkle.y - seg * Math.cos(halfRad),
      };
      const lKnee = {
        x: lAnkle.x + seg * Math.sin(halfRad),
        y: lAnkle.y - seg * Math.cos(halfRad),
      };
      const hipY = rKnee.y - seg * Math.cos(halfRad);
      lms[POSE_LANDMARK_INDEX.RIGHT_HIP] = { x: rAnkle.x, y: hipY, visibility: 0.99 };
      lms[POSE_LANDMARK_INDEX.LEFT_HIP] = { x: lAnkle.x, y: hipY, visibility: 0.99 };
      lms[POSE_LANDMARK_INDEX.RIGHT_KNEE] = { ...rKnee, visibility: 0.99 };
      lms[POSE_LANDMARK_INDEX.LEFT_KNEE] = { ...lKnee, visibility: 0.99 };
      lms[POSE_LANDMARK_INDEX.RIGHT_ANKLE] = { ...rAnkle, visibility: 0.99 };
      lms[POSE_LANDMARK_INDEX.LEFT_ANKLE] = { ...lAnkle, visibility: 0.99 };
      return lms;
    };

    const sequence = [72, 63, 66, 62, 35, 27, 30, 26, 34, 27, 45, 67, 63, 68];
    sequence.forEach((deg, i) => {
      state = stepChairStandFrame(state, makePoseWithFlex(deg), i * 100);
    });
    expect(state.reps).toBe(1);
  });

  it("classifies neutral vs valgus_pelvic_drop mini-squat demos correctly", () => {
    let neutralState = createDynamicValgusState();
    let faultState = createDynamicValgusState();

    for (let ms = 0; ms <= 4800; ms += 100) {
      const tSec = ms / 1000;
      neutralState = stepDynamicValgusFrame(
        neutralState,
        generateMiniSquatFrame(tSec, "neutral")
      );
      faultState = stepDynamicValgusFrame(
        faultState,
        generateMiniSquatFrame(tSec, "valgus_pelvic_drop")
      );
    }

    const neutralSummary = finalizeDynamicValgusTest(neutralState);
    expect(neutralSummary.peakRightFppaDeg).toBe(0);
    expect(neutralSummary.peakLeftFppaDeg).toBe(0);
    expect(neutralSummary.maxPelvicDropDeg).toBe(0);
    expect(neutralSummary.valgusRisk).toBe("normal");
    expect(neutralSummary.trendelenburgFlag).toBe(false);

    const faultSummary = finalizeDynamicValgusTest(faultState);
    expect(faultSummary.peakRightFppaDeg).toBeGreaterThan(15);
    expect(faultSummary.peakLeftFppaDeg).toBeGreaterThan(15);
    expect(faultSummary.maxPelvicDropDeg).toBeGreaterThanOrEqual(4);
    expect(faultSummary.valgusRisk).toBe("elevated");
    expect(faultSummary.trendelenburgFlag).toBe(true);
  });

  it("returns 0 deg FPPA for varus bow-leg alignment", () => {
    const lms = generateMiniSquatFrame(0, "neutral");
    // Move knees laterally away from midline (varus).
    lms[POSE_LANDMARK_INDEX.RIGHT_KNEE] = { x: 0.34, y: 0.57, visibility: 0.99 };
    lms[POSE_LANDMARK_INDEX.LEFT_KNEE] = { x: 0.66, y: 0.57, visibility: 0.99 };

    const state = stepDynamicValgusFrame(createDynamicValgusState(), lms);
    expect(state.currentRightFppaDeg).toBe(0);
    expect(state.currentLeftFppaDeg).toBe(0);
    expect(state.valgusRisk).toBe("normal");
  });
});
