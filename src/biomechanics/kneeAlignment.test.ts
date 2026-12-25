import { describe, expect, it } from "vitest";
import {
  POSE_LANDMARK_INDEX,
  analyzeLowerLimbAlignment,
  buildCombinedPTSessionPayload,
  classifyCoronalDeviation,
  classifyQAngle,
  classifySagittalExtension,
  computeMedianLandmarks,
  computeVisitDelta,
  deriveClinicalImplications,
  estimateBonyLandmarks,
  extractFacePrivacyRegion,
  toPTBaselineDeformityPayload,
  type NormalizedLandmark,
} from "./kneeAlignment";
import { DEMO_STAGE_ASPECT_RATIO, SAMPLE_PRESETS } from "../data/presets";

function createNeutralPose(overrides: Partial<Record<number, Partial<NormalizedLandmark>>> = {}): NormalizedLandmark[] {
  const landmarks: NormalizedLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.9,
  }));

  // Unmirrored anterior view:
  // Patient RIGHT leg = viewer LEFT (x < 0.5)
  // Patient LEFT leg  = viewer RIGHT (x > 0.5)
  const defaults: Record<number, NormalizedLandmark> = {
    [POSE_LANDMARK_INDEX.NOSE]: { x: 0.5, y: 0.08, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.RIGHT_SHOULDER]: { x: 0.36, y: 0.14, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.LEFT_SHOULDER]: { x: 0.64, y: 0.14, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.39, y: 0.28, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.61, y: 0.28, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.39, y: 0.56, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.61, y: 0.56, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.RIGHT_ANKLE]: { x: 0.39, y: 0.84, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { x: 0.61, y: 0.84, visibility: 0.98 },
    [POSE_LANDMARK_INDEX.RIGHT_HEEL]: { x: 0.38, y: 0.88, visibility: 0.95 },
    [POSE_LANDMARK_INDEX.LEFT_HEEL]: { x: 0.62, y: 0.88, visibility: 0.95 },
    [POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX]: { x: 0.36, y: 0.91, visibility: 0.95 },
    [POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX]: { x: 0.64, y: 0.91, visibility: 0.95 },
  };

  for (const [idxStr, lm] of Object.entries(defaults)) {
    landmarks[Number(idxStr)] = lm;
  }
  for (const [idxStr, patch] of Object.entries(overrides)) {
    const idx = Number(idxStr);
    landmarks[idx] = { ...landmarks[idx], ...patch };
  }
  return landmarks;
}

describe("kneeAlignment biomechanics engine", () => {
  it("classifies neutral bilateral standing alignment with level pelvis", () => {
    const result = analyzeLowerLimbAlignment({
      landmarks: createNeutralPose(),
      patientSex: "male",
      viewPlane: "anterior",
    });

    expect(result.primaryDeformity).toBe("none");
    expect(result.primarySeverity).toBeNull();
    expect(result.primarySide).toBeNull();

    expect(result.anterior.right.coronal.classification).toBe("neutral");
    expect(result.anterior.left.coronal.classification).toBe("neutral");
    expect(result.anterior.right.coronal.hkaProxyAngleDeg).toBe(180);
    expect(result.anterior.left.coronal.coronalDeviationDeg).toBe(0);

    expect(result.anterior.pelvicTilt.tiltDeg).toBe(0);
    expect(result.anterior.pelvicTilt.higherSide).toBe("level");
    expect(result.anterior.pelvicTilt.asymmetryFlag).toBe(false);

    expect(result.anterior.right.qAngle.source).toBe("estimated_pose");
    expect(result.anterior.right.qAngle.classification).toBe("normal");
    expect(result.anterior.right.qAngle.referenceRange).toEqual({ min: 10, max: 14 });
  });

  it("detects bilateral genu varus (O-leg) with positive coronal deviation", () => {
    // Bow knees laterally: right knee moves viewer-left (-x), left knee moves viewer-right (+x)
    const landmarks = createNeutralPose({
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.365, y: 0.56 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.635, y: 0.56 },
    });

    const result = analyzeLowerLimbAlignment({
      landmarks,
      patientSex: "male",
      viewPlane: "anterior",
    });

    expect(result.anterior.right.coronal.classification).toBe("varus");
    expect(result.anterior.left.coronal.classification).toBe("varus");
    expect(result.anterior.right.coronal.coronalDeviationDeg).toBeGreaterThan(7);
    expect(result.anterior.right.coronal.severity).toBe("moderate");
    expect(result.anterior.right.coronal.hkaProxyAngleDeg).toBeLessThan(173);
    expect(result.primaryDeformity).toBe("varus");
    expect(result.primarySide).toBe("bilateral");
    expect(result.primarySeverity).toBe("moderate");
  });

  it("detects bilateral genu valgus (X-leg) with negative coronal deviation and elevated Q-angle", () => {
    // Knees cave medially toward midline: right knee moves viewer-right (+x), left knee moves viewer-left (-x)
    const landmarks = createNeutralPose({
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.425, y: 0.56 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.575, y: 0.56 },
    });

    const result = analyzeLowerLimbAlignment({
      landmarks,
      patientSex: "female",
      viewPlane: "anterior",
    });

    expect(result.anterior.right.coronal.classification).toBe("valgus");
    expect(result.anterior.left.coronal.classification).toBe("valgus");
    expect(result.anterior.right.coronal.coronalDeviationDeg).toBeLessThan(-12);
    expect(result.anterior.right.coronal.severity).toBe("severe");
    expect(result.anterior.right.qAngle.classification).toBe("elevated");
    expect(result.primaryDeformity).toBe("valgus");
    expect(result.primarySeverity).toBe("severe");
    expect(result.primarySide).toBe("bilateral");
  });

  it("handles asymmetric unilateral varus and flags pelvic tilt obliquity", () => {
    const landmarks = createNeutralPose({
      // Right hip physically higher (smaller y)
      [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.39, y: 0.25 },
      [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.61, y: 0.27 },
      // Right leg varus, Left leg stays neutral
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.355, y: 0.55 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.61, y: 0.555 },
    });

    const result = analyzeLowerLimbAlignment({
      landmarks,
      patientSex: "female",
      viewPlane: "anterior",
    });

    expect(result.anterior.right.coronal.classification).toBe("varus");
    expect(result.anterior.left.coronal.classification).toBe("neutral");
    expect(result.primarySide).toBe("right");
    expect(result.primaryDeformity).toBe("varus");
    expect(result.anterior.pelvicTilt.higherSide).toBe("right");
    expect(result.anterior.pelvicTilt.tiltDeg).toBeGreaterThan(2);
    expect(result.anterior.pelvicTilt.asymmetryFlag).toBe(true);
  });

  it("enforces exact coronal severity band boundaries", () => {
    expect(classifyCoronalDeviation(0)).toEqual({ classification: "neutral", severity: null });
    expect(classifyCoronalDeviation(3)).toEqual({ classification: "neutral", severity: null });
    expect(classifyCoronalDeviation(-3)).toEqual({ classification: "neutral", severity: null });
    expect(classifyCoronalDeviation(3.1)).toEqual({ classification: "varus", severity: "mild" });
    expect(classifyCoronalDeviation(7)).toEqual({ classification: "varus", severity: "mild" });
    expect(classifyCoronalDeviation(7.1)).toEqual({ classification: "varus", severity: "moderate" });
    expect(classifyCoronalDeviation(-12)).toEqual({ classification: "valgus", severity: "moderate" });
    expect(classifyCoronalDeviation(-12.1)).toEqual({ classification: "valgus", severity: "severe" });
  });

  it("applies sex-specific Q-angle reference ranges (male 10-14°, female 15-17°)", () => {
    expect(classifyQAngle(12, "male").classification).toBe("normal");
    expect(classifyQAngle(9.5, "male").classification).toBe("decreased");
    expect(classifyQAngle(15, "male").classification).toBe("elevated");

    expect(classifyQAngle(16, "female").classification).toBe("normal");
    expect(classifyQAngle(14, "female").classification).toBe("decreased");
    expect(classifyQAngle(18.5, "female").classification).toBe("elevated");
  });

  it("switches to calibrated_landmarks and computes exact geometric Q-angle on manual pin override", () => {
    const landmarks = createNeutralPose();
    const autoRight = estimateBonyLandmarks(landmarks, "right", 1);

    // Construct exact right-leg geometry:
    // ASIS = (0.30, 0.25), Patella = (0.40, 0.55) => proximal down (+0.10, +0.30) = +18.43° from vertical
    // TT   = (0.40, 0.70) => distal down (0, +0.15) = 0° from vertical
    // Expected exact Q-angle = 18.4°
    const result = analyzeLowerLimbAlignment({
      landmarks,
      patientSex: "female",
      viewPlane: "anterior",
      calibration: {
        right: {
          asis: { x: 0.3, y: 0.25 },
          patella: { x: 0.4, y: 0.55 },
          tibialTuberosity: { x: 0.4, y: 0.7 },
        },
      },
    });

    expect(autoRight.patella).toEqual({ x: 0.39, y: 0.56 });
    expect(result.anterior.right.qAngle.source).toBe("calibrated_landmarks");
    expect(result.anterior.right.qAngle.angleDeg).toBe(18.4);
    expect(result.anterior.right.qAngle.classification).toBe("elevated");
    expect(result.anterior.right.qAngle.deviationFromBandDeg).toBe(1.4);

    // Uncalibrated left leg remains estimated_pose
    expect(result.anterior.left.qAngle.source).toBe("estimated_pose");
  });

  it("corrects angles for non-square image aspect ratio", () => {
    const landmarks = createNeutralPose({
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.365, y: 0.56 },
    });
    const square = analyzeLowerLimbAlignment({
      landmarks,
      patientSex: "male",
      viewPlane: "anterior",
      aspectRatio: 1,
    });
    const wide = analyzeLowerLimbAlignment({
      landmarks,
      patientSex: "male",
      viewPlane: "anterior",
      aspectRatio: 16 / 9,
    });

    expect(wide.anterior.right.coronal.coronalDeviationDeg).toBeGreaterThan(
      square.anterior.right.coronal.coronalDeviationDeg
    );
  });

  it("keeps coronal sign accurate even when left/right hips are horizontally mirrored", () => {
    const mirrored = createNeutralPose({
      [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.61, y: 0.28 },
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.64, y: 0.56 }, // bowed outward on viewer-right
      [POSE_LANDMARK_INDEX.RIGHT_ANKLE]: { x: 0.61, y: 0.84 },
      [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.39, y: 0.28 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.36, y: 0.56 }, // bowed outward on viewer-left
      [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { x: 0.39, y: 0.84 },
    });

    const result = analyzeLowerLimbAlignment({
      landmarks: mirrored,
      patientSex: "male",
      viewPlane: "anterior",
    });

    expect(result.anterior.right.coronal.classification).toBe("varus");
    expect(result.anterior.left.coronal.classification).toBe("varus");
  });

  it("classifies sagittal normal, borderline hyperextension, flexion contracture, and recurvatum for both facing directions", () => {
    // Band helper checks
    expect(classifySagittalExtension(0)).toEqual({
      classification: "normal",
      severity: null,
      borderlineHyperextension: false,
    });
    expect(classifySagittalExtension(-3.5)).toEqual({
      classification: "normal",
      severity: null,
      borderlineHyperextension: true,
    });
    expect(classifySagittalExtension(8)).toEqual({
      classification: "flexion_contracture",
      severity: "mild",
      borderlineHyperextension: false,
    });
    expect(classifySagittalExtension(15)).toEqual({
      classification: "flexion_contracture",
      severity: "moderate",
      borderlineHyperextension: false,
    });
    expect(classifySagittalExtension(24)).toEqual({
      classification: "flexion_contracture",
      severity: "severe",
      borderlineHyperextension: false,
    });
    expect(classifySagittalExtension(-8)).toEqual({
      classification: "recurvatum",
      severity: "mild",
      borderlineHyperextension: false,
    });
    expect(classifySagittalExtension(-13)).toEqual({
      classification: "recurvatum",
      severity: "moderate",
      borderlineHyperextension: false,
    });
    expect(classifySagittalExtension(-18)).toEqual({
      classification: "recurvatum",
      severity: "severe",
      borderlineHyperextension: false,
    });

    // Facing RIGHT: knee moving forward (+x) => flexion contracture
    const flexionRightFacing = createNeutralPose({
      [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.48, y: 0.25, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.53, y: 0.55, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_ANKLE]: { x: 0.48, y: 0.85, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_HEEL]: { x: 0.44, y: 0.89, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX]: { x: 0.58, y: 0.89, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.48, y: 0.25, visibility: 0.4 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.48, y: 0.55, visibility: 0.4 },
      [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { x: 0.48, y: 0.85, visibility: 0.4 },
    });
    const flexRes = analyzeLowerLimbAlignment({
      landmarks: flexionRightFacing,
      patientSex: "male",
      viewPlane: "sagittal",
    });
    expect(flexRes.sagittal.primarySide).toBe("right");
    expect(flexRes.sagittal.right.facingDirection).toBe(1);
    expect(flexRes.sagittal.right.extensionAngleDeg).toBeGreaterThan(15);
    expect(flexRes.primaryDeformity).toBe("flexion_contracture");
    expect(flexRes.primarySeverity).toBe("moderate");

    // Facing LEFT: knee bowing backward (+x) => genu recurvatum
    const recurvatumLeftFacing = createNeutralPose({
      [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.52, y: 0.25, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.56, y: 0.55, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { x: 0.52, y: 0.85, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_HEEL]: { x: 0.56, y: 0.89, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX]: { x: 0.42, y: 0.89, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.52, y: 0.25, visibility: 0.4 },
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.52, y: 0.55, visibility: 0.4 },
      [POSE_LANDMARK_INDEX.RIGHT_ANKLE]: { x: 0.52, y: 0.85, visibility: 0.4 },
    });
    const recRes = analyzeLowerLimbAlignment({
      landmarks: recurvatumLeftFacing,
      patientSex: "female",
      viewPlane: "sagittal",
    });
    expect(recRes.sagittal.primarySide).toBe("left");
    expect(recRes.sagittal.left.facingDirection).toBe(-1);
    expect(recRes.sagittal.left.extensionAngleDeg).toBeLessThan(-10);
    expect(recRes.primaryDeformity).toBe("recurvatum");
    expect(recRes.primarySeverity).toBe("severe");

    const flexTh = toPTBaselineDeformityPayload(flexRes, {
      assessedAt: "2026-12-20T08:00:00.000Z",
      language: "th",
    });
    expect(flexTh.pt_deformity_note).toContain("ระดับปานกลาง");
    expect(flexTh.pt_deformity_note).not.toMatch(/\b(mild|moderate|severe)\b/i);
  });

  it("exports PTBaselineAssessment-compatible deformity payload in EN and TH", () => {
    const varusPose = createNeutralPose({
      [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.39, y: 0.26 },
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.362, y: 0.55 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.635, y: 0.56 },
    });
    const result = analyzeLowerLimbAlignment({
      landmarks: varusPose,
      patientSex: "female",
      viewPlane: "anterior",
    });

    const payloadEn = toPTBaselineDeformityPayload(result, {
      assessedAt: "2026-12-20T08:00:00.000Z",
      language: "en",
    });

    expect(payloadEn.pt_deformity).toBe("varus");
    expect(["mild", "moderate", "severe"]).toContain(payloadEn.pt_deformity_severity);
    expect(payloadEn.pt_deformity_note).toMatch(/2D anterior pose screening/);
    // Zero Thai characters in EN payload
    expect(payloadEn.pt_deformity_note).not.toMatch(/[\u0E00-\u0E7F]/);
    expect(payloadEn.assessment_meta.clinical_disclaimer).not.toMatch(/[\u0E00-\u0E7F]/);
    expect(payloadEn.pt_lld_cue?.asymmetry_flag).toBe(true);
    expect(payloadEn.left.side).toBe("left");
    expect(payloadEn.right.side).toBe("right");

    const payloadTh = toPTBaselineDeformityPayload(result, {
      assessedAt: "2026-12-20T08:00:00.000Z",
      language: "th",
    });
    expect(payloadTh.pt_deformity_note).toMatch(/[\u0E00-\u0E7F]/);
  });

  it("throws a clear error when required landmarks are missing", () => {
    expect(() =>
      analyzeLowerLimbAlignment({
        landmarks: [],
        patientSex: "male",
        viewPlane: "anterior",
      })
    ).toThrow(/Missing or invalid pose landmark/);
  });

  it("computes coordinate-wise median landmarks across odd/even frames and rejects outliers", () => {
    const f1: NormalizedLandmark[] = [
      { x: 0.4, y: 0.2, z: -0.1, visibility: 0.9 },
      { x: 0.6, y: 0.8 },
    ];
    const f2: NormalizedLandmark[] = [
      { x: 0.42, y: 0.22, z: 0.0, visibility: 0.95 },
      { x: 0.61, y: 0.82 },
    ];
    const f3: NormalizedLandmark[] = [
      { x: 0.99, y: 0.99, z: 5.0, visibility: 0.1 }, // outlier spike
      { x: 0.65, y: 0.79 },
    ];

    const oddMedian = computeMedianLandmarks([f1, f2, f3]);
    expect(oddMedian[0]).toEqual({ x: 0.42, y: 0.22, z: 0.0, visibility: 0.9 });
    expect(oddMedian[1]).toEqual({ x: 0.61, y: 0.8 });
    expect(oddMedian[1].z).toBeUndefined();
    expect(oddMedian[1].visibility).toBeUndefined();

    const evenMedian = computeMedianLandmarks([f1, f2]);
    expect(evenMedian[0].x).toBeCloseTo(0.41, 6);
    expect(evenMedian[0].y).toBeCloseTo(0.21, 6);
    expect(evenMedian[0].z).toBeCloseTo(-0.05, 6);
    expect(evenMedian[0].visibility).toBeCloseTo(0.925, 6);

    expect(() => computeMedianLandmarks([])).toThrow(/empty frame list/i);
    expect(() => computeMedianLandmarks([f1, [f1[0]]])).toThrow(/Inconsistent landmark count/i);
  });

  it("extracts padded face privacy oval from face landmarks and falls back cleanly when ears/eyes are default", () => {
    expect(extractFacePrivacyRegion([])).toBeNull();

    // Preset fallback: indices 1..10 are placeholder (0.5, 0.5) far from nose (0.5, 0.06)
    const presetFallback = extractFacePrivacyRegion(SAMPLE_PRESETS[0].landmarks);
    expect(presetFallback).not.toBeNull();
    expect(presetFallback!.visible).toBe(true);
    expect(presetFallback!.cx).toBeCloseTo(0.5, 2);
    expect(presetFallback!.cy).toBeGreaterThanOrEqual(0);
    expect(presetFallback!.cy).toBeLessThan(0.12);
    expect(presetFallback!.rx).toBeGreaterThan(0.05);
    expect(presetFallback!.ry).toBeGreaterThan(0.06);

    // Sagittal fallback: narrow shoulders
    const sagittalFallback = extractFacePrivacyRegion(SAMPLE_PRESETS[4].landmarks);
    expect(sagittalFallback).not.toBeNull();
    expect(sagittalFallback!.visible).toBe(true);
    expect(sagittalFallback!.cx).toBeGreaterThan(0.45);
    expect(sagittalFallback!.cx).toBeLessThan(0.6);

    // Real face landmarks 0..10
    const realFace = createNeutralPose({
      0: { x: 0.48, y: 0.14, visibility: 0.99 },
      1: { x: 0.49, y: 0.12, visibility: 0.98 },
      2: { x: 0.5, y: 0.12, visibility: 0.98 },
      3: { x: 0.51, y: 0.12, visibility: 0.98 },
      4: { x: 0.47, y: 0.12, visibility: 0.98 },
      5: { x: 0.46, y: 0.12, visibility: 0.98 },
      6: { x: 0.45, y: 0.12, visibility: 0.98 },
      7: { x: 0.53, y: 0.13, visibility: 0.95 },
      8: { x: 0.43, y: 0.13, visibility: 0.95 },
      9: { x: 0.495, y: 0.165, visibility: 0.96 },
      10: { x: 0.465, y: 0.165, visibility: 0.96 },
    });
    const realRegion = extractFacePrivacyRegion(realFace);
    expect(realRegion).not.toBeNull();
    expect(realRegion!.visible).toBe(true);
    expect(realRegion!.cx).toBeCloseTo(0.48, 2);
    expect(realRegion!.cy).toBeCloseTo(0.14, 2);
    expect(realRegion!.rx).toBeGreaterThanOrEqual(0.06);
    expect(realRegion!.ry).toBeGreaterThanOrEqual(0.07);

    // Low nose visibility marks visible: false
    const hiddenFace = createNeutralPose({
      [POSE_LANDMARK_INDEX.NOSE]: { x: 0.5, y: 0.08, visibility: 0.05 },
    });
    const hiddenRegion = extractFacePrivacyRegion(hiddenFace);
    expect(hiddenRegion?.visible).toBe(false);
  });

  it("derives bilingual clinical implications with zero Thai characters in EN fields", () => {
    const thaiRe = /[\u0E00-\u0E7F]/;

    // Neutral anterior pose -> single info item
    const neutralRes = analyzeLowerLimbAlignment({
      landmarks: createNeutralPose(),
      patientSex: "male",
      viewPlane: "anterior",
    });
    const neutralItems = deriveClinicalImplications(neutralRes);
    expect(neutralItems).toHaveLength(1);
    expect(neutralItems[0].severity).toBe("info");
    expect(neutralItems[0].title_en).not.toMatch(thaiRe);
    expect(neutralItems[0].detail_en).not.toMatch(thaiRe);
    expect(neutralItems[0].title_th).toMatch(thaiRe);

    // Severe valgus + elevated Q-angle + pelvic tilt + ROM & functional flags
    const severePose = createNeutralPose({
      [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.39, y: 0.25 },
      [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.61, y: 0.28 },
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.43, y: 0.56 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.57, y: 0.56 },
    });
    const severeRes = analyzeLowerLimbAlignment({
      landmarks: severePose,
      patientSex: "female",
      viewPlane: "anterior",
    });
    const severeItems = deriveClinicalImplications(severeRes, {
      aromFlexDeg: 88,
      fppaPeakDeg: 18.5,
      pelvicDropDeg: 4.5,
    });
    const ids = severeItems.map((i) => i.id);
    expect(ids).toContain("severe_deformity");
    expect(ids).toContain("elevated_q_angle");
    expect(ids).toContain("pelvic_tilt_asymmetry");
    expect(ids).toContain("limited_arom_flexion");
    expect(ids).toContain("elevated_dynamic_valgus");
    expect(ids).toContain("trendelenburg_pelvic_drop");
    const severeItem = severeItems.find((i) => i.id === "severe_deformity");
    expect(severeItem?.severity).toBe("high");
    expect(severeItem?.suggested_max_tier).toBe(2);
    for (const item of severeItems) {
      expect(item.title_en).not.toMatch(thaiRe);
      expect(item.detail_en).not.toMatch(thaiRe);
      expect(item.title_th).toMatch(thaiRe);
      expect(item.detail_th).toMatch(thaiRe);
    }

    // Recurvatum precaution
    const recRes = analyzeLowerLimbAlignment({
      landmarks: SAMPLE_PRESETS[5].landmarks,
      patientSex: "female",
      viewPlane: "sagittal",
      aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    });
    const recItems = deriveClinicalImplications(recRes);
    const recItem = recItems.find((i) => i.id === "recurvatum");
    expect(recItem?.severity).toBe("caution");
    expect(recItem?.detail_en).toMatch(/TKE/i);
    expect(recItem?.detail_en).not.toMatch(thaiRe);

    // Flexion contracture precaution
    const flexRes = analyzeLowerLimbAlignment({
      landmarks: SAMPLE_PRESETS[4].landmarks,
      patientSex: "male",
      viewPlane: "sagittal",
      aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    });
    const flexItems = deriveClinicalImplications(flexRes);
    const flexItem = flexItems.find((i) => i.id === "flexion_contracture");
    expect(flexItem?.severity).toBe("caution");
    expect(flexItem?.detail_en).toMatch(/hamstring/i);
    expect(flexItem?.detail_en).not.toMatch(thaiRe);
  });

  it("computes rounded 1-decimal longitudinal visit deltas (current - baseline)", () => {
    const baseline = analyzeLowerLimbAlignment({
      landmarks: SAMPLE_PRESETS[1].landmarks, // varus
      patientSex: "male",
      viewPlane: "anterior",
      aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    });
    const current = analyzeLowerLimbAlignment({
      landmarks: SAMPLE_PRESETS[0].landmarks, // normal
      patientSex: "male",
      viewPlane: "anterior",
      aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    });

    const delta = computeVisitDelta(baseline, current);
    expect(delta.coronalRightDeltaDeg).toBeLessThan(0);
    expect(delta.coronalLeftDeltaDeg).toBeLessThan(0);
    expect(Object.is(delta.pelvicTiltDeltaDeg, -0)).toBe(false);

    const zeroDelta = computeVisitDelta(current, current);
    expect(zeroDelta).toEqual({
      coronalRightDeltaDeg: 0,
      coronalLeftDeltaDeg: 0,
      qAngleRightDeltaDeg: 0,
      qAngleLeftDeltaDeg: 0,
      pelvicTiltDeltaDeg: 0,
      sagittalExtDeltaDeg: 0,
    });
  });

  it("builds backward-compatible combined multi-view PT session payloads in EN and TH", () => {
    const thaiRe = /[\u0E00-\u0E7F]/;

    expect(() => buildCombinedPTSessionPayload({})).toThrow(/At least one alignment view/i);

    const anteriorMildVarus = analyzeLowerLimbAlignment({
      landmarks: SAMPLE_PRESETS[1].landmarks, // varus
      patientSex: "male",
      viewPlane: "anterior",
      aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    });
    const sagittalModerateRec = analyzeLowerLimbAlignment({
      landmarks: SAMPLE_PRESETS[5].landmarks, // recurvatum moderate
      patientSex: "male",
      viewPlane: "sagittal",
      aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    });

    const combinedEn = buildCombinedPTSessionPayload({
      anterior: anteriorMildVarus,
      sagittal: sagittalModerateRec,
      aromFlexDeg: 91.4,
      promFlexDeg: 102.2,
      extensionLagDeg: 0,
      functionalScreening: { peakRightFppaDeg: 17.2, maxPelvicDropDeg: 4.3 },
      assessedAt: "2026-12-25T10:00:00.000Z",
      language: "en",
    });

    expect(combinedEn.session_views).toEqual({
      anterior_captured: true,
      sagittal_captured: true,
      rom_captured: true,
      functional_captured: true,
    });
    expect(combinedEn.pt_arom_flex).toBe(91.4);
    expect(combinedEn.pt_prom_flex).toBe(102.2);
    expect(combinedEn.pt_extension_lag_deg).toBe(0);
    expect(combinedEn.pt_lld_cue).not.toBeNull();
    expect(combinedEn.pt_deformity_note).toMatch(/anterior/i);
    expect(combinedEn.pt_deformity_note).toMatch(/sagittal/i);
    expect(combinedEn.pt_deformity_note).not.toMatch(thaiRe);
    expect(combinedEn.left.sagittal_classification).toBe(
      sagittalModerateRec.sagittal.left.classification
    );
    expect(combinedEn.right.sagittal_classification).toBe(
      sagittalModerateRec.sagittal.right.classification
    );
    expect(combinedEn.left.coronal_classification).toBe(
      anteriorMildVarus.anterior.left.coronal.classification
    );
    const impIds = combinedEn.clinical_implications.map((i) => i.id);
    expect(impIds).toContain("recurvatum");
    expect(impIds).toContain("limited_arom_flexion");
    expect(impIds).toContain("elevated_dynamic_valgus");
    expect(impIds).toContain("trendelenburg_pelvic_drop");

    // TH combined payload contains Thai and omits English severity labels
    const combinedTh = buildCombinedPTSessionPayload({
      anterior: anteriorMildVarus,
      sagittal: sagittalModerateRec,
      assessedAt: "2026-12-25T10:00:00.000Z",
      language: "th",
    });
    expect(combinedTh.pt_deformity_note).toMatch(thaiRe);
    expect(combinedTh.pt_deformity_note).not.toMatch(/\b(mild|moderate|severe)\b/i);
    expect(combinedTh.session_views.rom_captured).toBe(false);
    expect(combinedTh.session_views.functional_captured).toBe(false);

    // Sagittal-only picks sagittal and sets pt_lld_cue to null
    const sagOnly = buildCombinedPTSessionPayload({
      sagittal: sagittalModerateRec,
      language: "en",
    });
    expect(sagOnly.pt_deformity).toBe("recurvatum");
    expect(sagOnly.pt_lld_cue).toBeNull();
    expect(sagOnly.session_views.anterior_captured).toBe(false);
    expect(sagOnly.session_views.sagittal_captured).toBe(true);
  });

  it("preserves SAMPLE_PRESETS[1] as varus and validates new sagittal_recurvatum and rom_flexion_supine presets", () => {
    expect(SAMPLE_PRESETS[0].id).toBe("normal");
    expect(SAMPLE_PRESETS[1].id).toBe("varus");
    expect(SAMPLE_PRESETS[2].id).toBe("valgus");
    expect(SAMPLE_PRESETS[3].id).toBe("asymmetric_varus");
    expect(SAMPLE_PRESETS[4].id).toBe("sagittal_flexion");
    expect(SAMPLE_PRESETS[5].id).toBe("sagittal_recurvatum");
    expect(SAMPLE_PRESETS[6].id).toBe("rom_flexion_supine");

    const rec = analyzeLowerLimbAlignment({
      landmarks: SAMPLE_PRESETS[5].landmarks,
      patientSex: "male",
      viewPlane: "sagittal",
      aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    });
    expect(rec.sagittal.right.facingDirection).toBe(1);
    expect(rec.sagittal.right.extensionAngleDeg).toBeLessThanOrEqual(-10);
    expect(rec.sagittal.right.extensionAngleDeg).toBeGreaterThanOrEqual(-13);
    expect(rec.primaryDeformity).toBe("recurvatum");
    expect(rec.primarySeverity).toBe("moderate");

    const rom = analyzeLowerLimbAlignment({
      landmarks: SAMPLE_PRESETS[6].landmarks,
      patientSex: "female",
      viewPlane: "sagittal",
      aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    });
    const flexionDeg = 180 - rom.sagittal[rom.sagittal.primarySide].interiorAngleDeg;
    expect(flexionDeg).toBeGreaterThanOrEqual(110);
    expect(flexionDeg).toBeLessThanOrEqual(115);
  });
});

