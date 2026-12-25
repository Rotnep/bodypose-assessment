import { describe, expect, it } from "vitest";
import { POSE_LANDMARK_INDEX, type NormalizedLandmark } from "./kneeAlignment";
import { evaluateCaptureQuality } from "./captureQuality";
import { DEMO_STAGE_ASPECT_RATIO, SAMPLE_PRESETS } from "../data/presets";

const THAI_REGEX = /[\u0E00-\u0E7F]/;

function makeStandingAnterior(
  overrides: Partial<Record<number, Partial<NormalizedLandmark>>> = {}
): NormalizedLandmark[] {
  const lms: NormalizedLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.9,
  }));
  const defaults: Record<number, NormalizedLandmark> = {
    [POSE_LANDMARK_INDEX.NOSE]: { x: 0.5, y: 0.08, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.RIGHT_SHOULDER]: { x: 0.34, y: 0.14, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.LEFT_SHOULDER]: { x: 0.66, y: 0.14, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.37, y: 0.28, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.63, y: 0.28, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.38, y: 0.56, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.62, y: 0.56, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.RIGHT_ANKLE]: { x: 0.39, y: 0.84, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { x: 0.61, y: 0.84, visibility: 0.98 },
  };
  for (const [k, v] of Object.entries(defaults)) {
    lms[Number(k)] = v;
  }
  for (const [k, patch] of Object.entries(overrides)) {
    lms[Number(k)] = { ...lms[Number(k)], ...patch };
  }
  return lms;
}

describe("captureQuality", () => {
  it("rates well-framed anterior and sagittal presets as good with zero warnings", () => {
    const normalReport = evaluateCaptureQuality({
      landmarks: SAMPLE_PRESETS[0].landmarks,
      viewPlane: "anterior",
      aspectRatio: DEMO_STAGE_ASPECT_RATIO,
      cameraTiltDeg: 0.8,
    });
    expect(normalReport.status).toBe("good");
    expect(normalReport.scorePct).toBe(100);
    expect(normalReport.visibilityOk).toBe(true);
    expect(normalReport.framingOk).toBe(true);
    expect(normalReport.orientationOk).toBe(true);
    expect(normalReport.cameraLevelOk).toBe(true);
    expect(normalReport.warnings_en).toHaveLength(0);
    expect(normalReport.warnings_th).toHaveLength(0);

    const sagittalFlexReport = evaluateCaptureQuality({
      landmarks: SAMPLE_PRESETS[4].landmarks,
      viewPlane: "sagittal",
      aspectRatio: DEMO_STAGE_ASPECT_RATIO,
      cameraTiltDeg: -2.5,
    });
    expect(sagittalFlexReport.status).toBe("good");
    expect(sagittalFlexReport.visibilityOk).toBe(true);
    expect(sagittalFlexReport.framingOk).toBe(true);
    expect(sagittalFlexReport.orientationOk).toBe(true);
    expect(sagittalFlexReport.cameraLevelOk).toBe(true);
    expect(sagittalFlexReport.scorePct).toBe(100);

    const recurvatumReport = evaluateCaptureQuality({
      landmarks: SAMPLE_PRESETS[5].landmarks,
      viewPlane: "sagittal",
      aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    });
    expect(recurvatumReport.status).toBe("good");
    expect(recurvatumReport.scorePct).toBe(100);
  });

  it("downgrades moderate visibility (0.35-0.54) to fair and low (<0.35) to poor", () => {
    const fairPose = makeStandingAnterior({
      [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { visibility: 0.45 },
    });
    const fair = evaluateCaptureQuality({
      landmarks: fairPose,
      viewPlane: "anterior",
    });
    expect(fair.visibilityOk).toBe(false);
    expect(fair.status).toBe("fair");
    expect(fair.minLowerBodyVisibility).toBe(0.45);
    expect(fair.warnings_en.length).toBe(fair.warnings_th.length);
    fair.warnings_en.forEach((w) => expect(w).not.toMatch(THAI_REGEX));
    fair.warnings_th.forEach((w) => expect(w).toMatch(THAI_REGEX));

    const poorPose = makeStandingAnterior({
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { visibility: 0.25 },
    });
    const poor = evaluateCaptureQuality({
      landmarks: poorPose,
      viewPlane: "anterior",
    });
    expect(poor.visibilityOk).toBe(false);
    expect(poor.status).toBe("poor");
    expect(poor.warnings_en.length).toBeGreaterThan(0);
    poor.warnings_en.forEach((w) => expect(w).not.toMatch(THAI_REGEX));
  });

  it("flags subject too far, too close, or near image margins", () => {
    // Too far: body height ratio ~ 0.30 (< 0.45)
    const farPose = makeStandingAnterior({
      [POSE_LANDMARK_INDEX.RIGHT_SHOULDER]: { x: 0.44, y: 0.35 },
      [POSE_LANDMARK_INDEX.LEFT_SHOULDER]: { x: 0.56, y: 0.35 },
      [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.45, y: 0.45 },
      [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.55, y: 0.45 },
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.45, y: 0.55 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.55, y: 0.55 },
      [POSE_LANDMARK_INDEX.RIGHT_ANKLE]: { x: 0.45, y: 0.65 },
      [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { x: 0.55, y: 0.65 },
    });
    const farReport = evaluateCaptureQuality({
      landmarks: farPose,
      viewPlane: "anterior",
    });
    expect(farReport.framingOk).toBe(false);
    expect(farReport.bodyHeightRatio).toBeLessThan(0.45);
    expect(farReport.warnings_en.some((w) => /too far/i.test(w))).toBe(true);
    farReport.warnings_en.forEach((w) => expect(w).not.toMatch(THAI_REGEX));

    // Near bottom/top edge (< 0.03 or > 0.97)
    const edgePose = makeStandingAnterior({
      [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { y: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_ANKLE]: { y: 0.99 },
    });
    const edgeReport = evaluateCaptureQuality({
      landmarks: edgePose,
      viewPlane: "anterior",
    });
    expect(edgeReport.framingOk).toBe(false);
    expect(edgeReport.warnings_en.some((w) => /edge/i.test(w))).toBe(true);
    edgeReport.warnings_en.forEach((w) => expect(w).not.toMatch(THAI_REGEX));
  });

  it("validates anterior vs sagittal orientation and severe torso twist", () => {
    // Sagittal preset evaluated as anterior should fail orientationOk
    const wrongAnterior = evaluateCaptureQuality({
      landmarks: SAMPLE_PRESETS[4].landmarks,
      viewPlane: "anterior",
      aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    });
    expect(wrongAnterior.orientationOk).toBe(false);

    // Anterior preset evaluated as sagittal should fail orientationOk
    const wrongSagittal = evaluateCaptureQuality({
      landmarks: SAMPLE_PRESETS[0].landmarks,
      viewPlane: "sagittal",
      aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    });
    expect(wrongSagittal.orientationOk).toBe(false);

    // Severely twisted anterior torso (shoulder width collapsed relative to hip width)
    const twisted = makeStandingAnterior({
      [POSE_LANDMARK_INDEX.RIGHT_SHOULDER]: { x: 0.48, y: 0.14 },
      [POSE_LANDMARK_INDEX.LEFT_SHOULDER]: { x: 0.52, y: 0.14 },
    });
    const twistedReport = evaluateCaptureQuality({
      landmarks: twisted,
      viewPlane: "anterior",
    });
    expect(twistedReport.orientationOk).toBe(false);
    twistedReport.warnings_en.forEach((w) => expect(w).not.toMatch(THAI_REGEX));
  });

  it("checks camera tilt tolerance (±3 deg)", () => {
    const level = evaluateCaptureQuality({
      landmarks: makeStandingAnterior(),
      viewPlane: "anterior",
      cameraTiltDeg: 3,
    });
    expect(level.cameraLevelOk).toBe(true);
    expect(level.status).toBe("good");

    const tilted = evaluateCaptureQuality({
      landmarks: makeStandingAnterior(),
      viewPlane: "anterior",
      cameraTiltDeg: -5.2,
    });
    expect(tilted.cameraLevelOk).toBe(false);
    expect(tilted.status).toBe("fair");
    expect(tilted.warnings_en.some((w) => /5\.2/.test(w))).toBe(true);
    tilted.warnings_en.forEach((w) => expect(w).not.toMatch(THAI_REGEX));
    tilted.warnings_th.forEach((w) => expect(w).toMatch(THAI_REGEX));
  });

  it("handles missing landmarks gracefully without throwing", () => {
    const empty = evaluateCaptureQuality({
      landmarks: [],
      viewPlane: "anterior",
    });
    expect(empty.status).toBe("poor");
    expect(empty.scorePct).toBe(0);
    expect(empty.visibilityOk).toBe(false);
    expect(empty.framingOk).toBe(false);
    expect(empty.orientationOk).toBe(false);
    expect(empty.warnings_en.length).toBeGreaterThan(0);
    empty.warnings_en.forEach((w) => expect(w).not.toMatch(THAI_REGEX));
  });
});
