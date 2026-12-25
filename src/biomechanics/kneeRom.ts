/**
 * Pure sagittal knee flexion Range of Motion (ROM) screening module.
 *
 * Imports only shared pose index, angle helper, and core types from `./kneeAlignment`.
 * Zero browser globals and zero MediaPipe runtime imports.
 */

import {
  POSE_LANDMARK_INDEX,
  angleBetweenVectorsDeg,
  type LegSide,
  type NormalizedLandmark,
  type Point2D,
} from "./kneeAlignment";

export type RomClassification =
  | "severely_limited"
  | "functional_minimal"
  | "good_functional"
  | "full";

export interface KneeRomOptions {
  side?: LegSide | "auto";
  /** Image/canvas width divided by height to avoid aspect-ratio angle distortion. Defaults to 1. */
  aspectRatio?: number;
}

export interface KneeRomFrameMetrics {
  side: LegSide;
  /** Interior angle Hip -> Knee -> Ankle in degrees (180 = full extension). */
  interiorAngleDeg: number;
  /** Active knee flexion angle in degrees (0 = straight leg, higher = more flexion). */
  flexionDeg: number;
  /** Extension deficit from 0 deg full extension (matches current flexion angle). */
  extensionDeficitDeg: number;
  /** Flagged true when knee rests between > 5 deg and < 45 deg flexion. */
  extensionLagFlag: boolean;
  classification: RomClassification;
  hip: Point2D;
  knee: Point2D;
  ankle: Point2D;
  visibility: number;
}

export interface KneeRomTrackerState {
  side: LegSide | "auto";
  peakFlexionDeg: number;
  minFlexionDeg: number;
  currentFlexionDeg: number;
  activeArcDeg: number;
  sampleCount: number;
  /** Ring buffer of recent flexion samples (max 60). */
  history: number[];
}

export const ROM_HISTORY_MAX_LENGTH = 60;

export const ROM_CLASSIFICATION_THRESHOLDS = {
  severelyLimitedMaxExclusive: 90,
  functionalMinimalMaxExclusive: 110,
  goodFunctionalMaxExclusive: 125,
  extensionLagMinExclusive: 5,
  extensionLagMaxExclusive: 45,
} as const;

function round1(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function round4(value: number): number {
  const rounded = Math.round(value * 10000) / 10000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function safeAspectRatio(aspectRatio?: number): number {
  return aspectRatio && aspectRatio > 0 && Number.isFinite(aspectRatio)
    ? aspectRatio
    : 1;
}

function scalePoint(p: Point2D, aspectRatio: number): Point2D {
  return { x: p.x * aspectRatio, y: p.y };
}

function vecSub(a: Point2D, b: Point2D): Point2D {
  return { x: a.x - b.x, y: a.y - b.y };
}

function safeLandmark(
  landmarks: readonly NormalizedLandmark[],
  index: number
): NormalizedLandmark {
  const lm = landmarks[index];
  if (!lm || !Number.isFinite(lm.x) || !Number.isFinite(lm.y)) {
    throw new Error(`Missing or invalid pose landmark at index ${index}.`);
  }
  return lm;
}

function meanVisibility(lms: readonly NormalizedLandmark[]): number {
  if (lms.length === 0) return 0;
  const total = lms.reduce((sum, lm) => sum + (lm.visibility ?? 1), 0);
  return round4(clamp(total / lms.length, 0, 1));
}

function getLegIndices(side: LegSide): { hip: number; knee: number; ankle: number } {
  if (side === "left") {
    return {
      hip: POSE_LANDMARK_INDEX.LEFT_HIP,
      knee: POSE_LANDMARK_INDEX.LEFT_KNEE,
      ankle: POSE_LANDMARK_INDEX.LEFT_ANKLE,
    };
  }
  return {
    hip: POSE_LANDMARK_INDEX.RIGHT_HIP,
    knee: POSE_LANDMARK_INDEX.RIGHT_KNEE,
    ankle: POSE_LANDMARK_INDEX.RIGHT_ANKLE,
  };
}

function selectRomSide(
  landmarks: readonly NormalizedLandmark[],
  requested: LegSide | "auto"
): LegSide {
  if (requested === "left" || requested === "right") {
    return requested;
  }
  const leftIdx = getLegIndices("left");
  const rightIdx = getLegIndices("right");
  const leftVis =
    (landmarks[leftIdx.hip]?.visibility ?? 0) +
    (landmarks[leftIdx.knee]?.visibility ?? 0) +
    (landmarks[leftIdx.ankle]?.visibility ?? 0);
  const rightVis =
    (landmarks[rightIdx.hip]?.visibility ?? 0) +
    (landmarks[rightIdx.knee]?.visibility ?? 0) +
    (landmarks[rightIdx.ankle]?.visibility ?? 0);
  return leftVis > rightVis ? "left" : "right";
}

export function classifyKneeRom(flexionDeg: number): RomClassification {
  if (flexionDeg < ROM_CLASSIFICATION_THRESHOLDS.severelyLimitedMaxExclusive) {
    return "severely_limited";
  }
  if (flexionDeg < ROM_CLASSIFICATION_THRESHOLDS.functionalMinimalMaxExclusive) {
    return "functional_minimal";
  }
  if (flexionDeg < ROM_CLASSIFICATION_THRESHOLDS.goodFunctionalMaxExclusive) {
    return "good_functional";
  }
  return "full";
}

export function computeKneeFlexionRom(
  landmarks: readonly NormalizedLandmark[],
  options: KneeRomOptions = {}
): KneeRomFrameMetrics {
  const aspectRatio = safeAspectRatio(options.aspectRatio);
  const side = selectRomSide(landmarks, options.side ?? "auto");
  const idx = getLegIndices(side);

  const hip = safeLandmark(landmarks, idx.hip);
  const knee = safeLandmark(landmarks, idx.knee);
  const ankle = safeLandmark(landmarks, idx.ankle);

  const hipS = scalePoint(hip, aspectRatio);
  const kneeS = scalePoint(knee, aspectRatio);
  const ankleS = scalePoint(ankle, aspectRatio);

  const rawInterior = angleBetweenVectorsDeg(
    vecSub(hipS, kneeS),
    vecSub(ankleS, kneeS)
  );
  const interiorAngleDeg = round1(rawInterior);
  const flexionDeg = round1(Math.max(0, 180 - rawInterior));
  const extensionDeficitDeg = flexionDeg;
  const extensionLagFlag =
    flexionDeg > ROM_CLASSIFICATION_THRESHOLDS.extensionLagMinExclusive &&
    flexionDeg < ROM_CLASSIFICATION_THRESHOLDS.extensionLagMaxExclusive;

  return {
    side,
    interiorAngleDeg,
    flexionDeg,
    extensionDeficitDeg,
    extensionLagFlag,
    classification: classifyKneeRom(flexionDeg),
    hip: { x: hip.x, y: hip.y },
    knee: { x: knee.x, y: knee.y },
    ankle: { x: ankle.x, y: ankle.y },
    visibility: meanVisibility([hip, knee, ankle]),
  };
}

export function createRomTrackerState(
  side: LegSide | "auto" = "auto"
): KneeRomTrackerState {
  return {
    side,
    peakFlexionDeg: 0,
    minFlexionDeg: 0,
    currentFlexionDeg: 0,
    activeArcDeg: 0,
    sampleCount: 0,
    history: [],
  };
}

export function updateRomTracker(
  state: KneeRomTrackerState,
  frame: KneeRomFrameMetrics
): KneeRomTrackerState {
  const sampleCount = state.sampleCount + 1;
  const peakFlexionDeg =
    state.sampleCount === 0
      ? frame.flexionDeg
      : Math.max(state.peakFlexionDeg, frame.flexionDeg);
  const minFlexionDeg =
    state.sampleCount === 0
      ? frame.flexionDeg
      : Math.min(state.minFlexionDeg, frame.flexionDeg);
  const activeArcDeg = round1(Math.max(0, peakFlexionDeg - minFlexionDeg));
  const history = [...state.history, frame.flexionDeg].slice(
    -ROM_HISTORY_MAX_LENGTH
  );

  return {
    side: state.side,
    peakFlexionDeg,
    minFlexionDeg,
    currentFlexionDeg: frame.flexionDeg,
    activeArcDeg,
    sampleCount,
    history,
  };
}

/**
 * Generates a valid 33-point sagittal pose facing right (+x) whose computed
 * knee flexion matches `flexionDeg` accurately across 0..140 deg.
 */
export function generateSimulatedRomLandmarks(
  flexionDeg: number,
  aspectRatio = 1
): NormalizedLandmark[] {
  const aspect = safeAspectRatio(aspectRatio);
  const targetFlexDeg = clamp(flexionDeg, 0, 145);
  const thetaRad = (targetFlexDeg * Math.PI) / 180;
  // Share knee bend visually by flexing the hip forward ~35% of total angle.
  const thighAngleFromDown = thetaRad * 0.35;
  const tibiaAngleFromDown = thighAngleFromDown - thetaRad;

  const femurLen = 0.22;
  const tibiaLen = 0.22;

  const hipS: Point2D = { x: 0.5 * aspect, y: 0.34 };
  const kneeS: Point2D = {
    x: hipS.x + femurLen * Math.sin(thighAngleFromDown),
    y: hipS.y + femurLen * Math.cos(thighAngleFromDown),
  };
  const ankleS: Point2D = {
    x: kneeS.x + tibiaLen * Math.sin(tibiaAngleFromDown),
    y: kneeS.y + tibiaLen * Math.cos(tibiaAngleFromDown),
  };

  // Orient foot roughly perpendicular to tibia pointing anteriorly.
  const footDirX = Math.cos(tibiaAngleFromDown);
  const footDirY = -Math.sin(tibiaAngleFromDown);
  const heelS: Point2D = {
    x: ankleS.x - 0.025 * footDirX,
    y: ankleS.y + 0.028 - 0.025 * footDirY,
  };
  const footS: Point2D = {
    x: ankleS.x + 0.08 * footDirX,
    y: ankleS.y + 0.032 + 0.08 * footDirY,
  };

  const toNorm = (p: Point2D, visibility: number): NormalizedLandmark => ({
    x: round4(p.x / aspect),
    y: round4(p.y),
    z: 0,
    visibility,
  });

  const landmarks: NormalizedLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.5,
  }));

  landmarks[POSE_LANDMARK_INDEX.NOSE] = toNorm(
    { x: hipS.x + 0.015, y: 0.09 },
    0.96
  );
  landmarks[POSE_LANDMARK_INDEX.RIGHT_SHOULDER] = toNorm(
    { x: hipS.x - 0.005, y: 0.16 },
    0.98
  );
  landmarks[POSE_LANDMARK_INDEX.LEFT_SHOULDER] = toNorm(
    { x: hipS.x - 0.02, y: 0.165 },
    0.65
  );

  landmarks[POSE_LANDMARK_INDEX.RIGHT_HIP] = toNorm(hipS, 0.99);
  landmarks[POSE_LANDMARK_INDEX.RIGHT_KNEE] = toNorm(kneeS, 0.99);
  landmarks[POSE_LANDMARK_INDEX.RIGHT_ANKLE] = toNorm(ankleS, 0.98);
  landmarks[POSE_LANDMARK_INDEX.RIGHT_HEEL] = toNorm(heelS, 0.95);
  landmarks[POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX] = toNorm(footS, 0.95);

  // Far-side leg carries lower visibility so auto-selection prefers right side.
  landmarks[POSE_LANDMARK_INDEX.LEFT_HIP] = toNorm(
    { x: hipS.x - 0.015, y: hipS.y },
    0.62
  );
  landmarks[POSE_LANDMARK_INDEX.LEFT_KNEE] = toNorm(
    { x: kneeS.x - 0.015, y: kneeS.y },
    0.62
  );
  landmarks[POSE_LANDMARK_INDEX.LEFT_ANKLE] = toNorm(
    { x: ankleS.x - 0.015, y: ankleS.y },
    0.6
  );
  landmarks[POSE_LANDMARK_INDEX.LEFT_HEEL] = toNorm(
    { x: heelS.x - 0.015, y: heelS.y },
    0.58
  );
  landmarks[POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX] = toNorm(
    { x: footS.x - 0.015, y: footS.y },
    0.58
  );

  return landmarks;
}
