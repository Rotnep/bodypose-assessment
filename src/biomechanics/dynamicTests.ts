/**
 * Pure dynamic lower-limb functional test engines:
 * 1) 30-Second Chair Stand Test (30s-CST) with Jones & Rikli / CDC normative bands
 * 2) Dynamic Knee Valgus (FPPA) & Trendelenburg pelvic drop screen
 * 3) Deterministic animated frame generators for preview/testing
 *
 * Zero browser globals and zero MediaPipe runtime imports.
 */

import {
  POSE_LANDMARK_INDEX,
  angleBetweenVectorsDeg,
  type LegSide,
  type NormalizedLandmark,
  type PatientSex,
  type Point2D,
} from "./kneeAlignment";

export type ChairStandPhase = "seated" | "rising" | "standing" | "descending";
export type ChairStandNormativeClassification =
  | "below_average"
  | "average"
  | "above_average";
export type DynamicValgusRisk = "normal" | "mild" | "elevated";
export type ChairStandDemoProfile = "healthy" | "weak_quad";
export type MiniSquatDemoProfile = "neutral" | "valgus_pelvic_drop";

export interface ChairStandNormativeBand {
  ageBand: string;
  min: number;
  max: number;
  classification: ChairStandNormativeClassification;
}

export interface ChairStandOptions {
  aspectRatio?: number;
  durationLimitSec?: number;
}

export interface ChairStandState {
  phase: ChairStandPhase;
  reps: number;
  startedAtMs: number | null;
  elapsedSec: number;
  isComplete: boolean;
  hasReachedStanding: boolean;
  cycleStartMs: number | null;
  descentStartMs: number | null;
  currentKneeFlexionDeg: number;
  currentTrunkLeanDeg: number;
  peakTrunkLeanDeg: number;
  hipShiftAsymmetryPct: number;
  peakHipShiftAsymmetryPct: number;
  repDurationsSec: number[];
  descentDurationsSec: number[];
  /** Ring buffer of knee flexion angle samples (max 120). */
  kneeAngleHistory: number[];
}

export interface ChairStandSummary {
  reps: number;
  elapsedSec: number;
  isComplete: boolean;
  normative: ChairStandNormativeBand;
  avgRepDurationSec: number;
  avgDescentDurationSec: number;
  peakTrunkLeanDeg: number;
  peakHipShiftAsymmetryPct: number;
  quadWeaknessCue: boolean;
}

export interface FppaHistorySample {
  rightDeg: number;
  leftDeg: number;
  pelvicDropDeg: number;
}

export interface DynamicValgusState {
  currentRightFppaDeg: number;
  currentLeftFppaDeg: number;
  peakRightFppaDeg: number;
  peakLeftFppaDeg: number;
  currentPelvicDropDeg: number;
  maxPelvicDropDeg: number;
  valgusRisk: DynamicValgusRisk;
  trendelenburgFlag: boolean;
  sampleCount: number;
  /** Ring buffer of recent FPPA and pelvic drop samples (max 120). */
  fppaHistory: FppaHistorySample[];
}

export interface DynamicValgusSummary {
  peakRightFppaDeg: number;
  peakLeftFppaDeg: number;
  worstPeakFppaDeg: number;
  maxPelvicDropDeg: number;
  valgusRisk: DynamicValgusRisk;
  trendelenburgFlag: boolean;
  sampleCount: number;
}

export const CHAIR_STAND_THRESHOLDS = {
  seatedFlexionDeg: 65,
  standingFlexionDeg: 28,
  hysteresisDeg: 4,
  defaultDurationLimitSec: 30,
  historyMaxLength: 120,
  weakQuadTrunkLeanDeg: 25,
  weakQuadHipShiftPct: 10,
} as const;

export const DYNAMIC_VALGUS_THRESHOLDS = {
  mildMinDeg: 10,
  elevatedMinExclusiveDeg: 15,
  trendelenburgDropMinDeg: 4,
  historyMaxLength: 120,
} as const;

function round1(value: number): number {
  const rounded = Math.round(value * 10) / 10;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function round2(value: number): number {
  const rounded = Math.round(value * 100) / 100;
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

function midpoint(a: Point2D, b: Point2D): Point2D {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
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

function getLinePointAtY(a: Point2D, b: Point2D, y: number): Point2D {
  const dy = b.y - a.y;
  if (Math.abs(dy) < 1e-6) {
    return { x: (a.x + b.x) / 2, y };
  }
  const t = (y - a.y) / dy;
  return { x: a.x + t * (b.x - a.x), y };
}

function getLateralDirection(
  hip: Point2D,
  otherHip: Point2D,
  side: LegSide
): 1 | -1 {
  const midX = (hip.x + otherHip.x) / 2;
  if (Math.abs(hip.x - otherHip.x) < 1e-6) {
    return side === "left" ? 1 : -1;
  }
  return hip.x >= midX ? 1 : -1;
}

function computeLegFlexionDeg(
  landmarks: readonly NormalizedLandmark[],
  side: LegSide,
  aspectRatio: number
): { flexionDeg: number; visibility: number } {
  const hipIdx =
    side === "left" ? POSE_LANDMARK_INDEX.LEFT_HIP : POSE_LANDMARK_INDEX.RIGHT_HIP;
  const kneeIdx =
    side === "left" ? POSE_LANDMARK_INDEX.LEFT_KNEE : POSE_LANDMARK_INDEX.RIGHT_KNEE;
  const ankleIdx =
    side === "left"
      ? POSE_LANDMARK_INDEX.LEFT_ANKLE
      : POSE_LANDMARK_INDEX.RIGHT_ANKLE;

  const hip = safeLandmark(landmarks, hipIdx);
  const knee = safeLandmark(landmarks, kneeIdx);
  const ankle = safeLandmark(landmarks, ankleIdx);

  const interior = angleBetweenVectorsDeg(
    vecSub(scalePoint(hip, aspectRatio), scalePoint(knee, aspectRatio)),
    vecSub(scalePoint(ankle, aspectRatio), scalePoint(knee, aspectRatio))
  );
  const visibility =
    ((hip.visibility ?? 1) + (knee.visibility ?? 1) + (ankle.visibility ?? 1)) / 3;
  return { flexionDeg: Math.max(0, 180 - interior), visibility };
}

function computeBilateralFlexionDeg(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number
): number {
  const left = computeLegFlexionDeg(landmarks, "left", aspectRatio);
  const right = computeLegFlexionDeg(landmarks, "right", aspectRatio);
  if (Math.abs(left.visibility - right.visibility) > 0.2) {
    return round1(
      left.visibility > right.visibility ? left.flexionDeg : right.flexionDeg
    );
  }
  return round1((left.flexionDeg + right.flexionDeg) / 2);
}

function computeTrunkLeanDeg(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number
): number {
  const leftShoulder = scalePoint(
    safeLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_SHOULDER),
    aspectRatio
  );
  const rightShoulder = scalePoint(
    safeLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_SHOULDER),
    aspectRatio
  );
  const leftHip = scalePoint(
    safeLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_HIP),
    aspectRatio
  );
  const rightHip = scalePoint(
    safeLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_HIP),
    aspectRatio
  );

  const midShoulder = midpoint(leftShoulder, rightShoulder);
  const midHip = midpoint(leftHip, rightHip);
  // Screen y increases downward, so upright vertical vector points toward (0, -1).
  return round1(angleBetweenVectorsDeg(vecSub(midShoulder, midHip), { x: 0, y: -1 }));
}

function computeHipShiftAsymmetryPct(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number
): number {
  const leftHip = scalePoint(
    safeLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_HIP),
    aspectRatio
  );
  const rightHip = scalePoint(
    safeLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_HIP),
    aspectRatio
  );
  const leftAnkle = scalePoint(
    safeLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_ANKLE),
    aspectRatio
  );
  const rightAnkle = scalePoint(
    safeLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_ANKLE),
    aspectRatio
  );

  const midHipX = (leftHip.x + rightHip.x) / 2;
  const midAnkleX = (leftAnkle.x + rightAnkle.x) / 2;
  const stanceWidth = Math.max(0.08, Math.abs(leftAnkle.x - rightAnkle.x));
  return round1(clamp((Math.abs(midHipX - midAnkleX) / stanceWidth) * 100, 0, 100));
}

function computeMedialFppaDeg(
  landmarks: readonly NormalizedLandmark[],
  side: LegSide,
  aspectRatio: number
): number {
  const hipIdx =
    side === "left" ? POSE_LANDMARK_INDEX.LEFT_HIP : POSE_LANDMARK_INDEX.RIGHT_HIP;
  const otherHipIdx =
    side === "left" ? POSE_LANDMARK_INDEX.RIGHT_HIP : POSE_LANDMARK_INDEX.LEFT_HIP;
  const kneeIdx =
    side === "left" ? POSE_LANDMARK_INDEX.LEFT_KNEE : POSE_LANDMARK_INDEX.RIGHT_KNEE;
  const ankleIdx =
    side === "left"
      ? POSE_LANDMARK_INDEX.LEFT_ANKLE
      : POSE_LANDMARK_INDEX.RIGHT_ANKLE;

  const hipS = scalePoint(safeLandmark(landmarks, hipIdx), aspectRatio);
  const otherHipS = scalePoint(safeLandmark(landmarks, otherHipIdx), aspectRatio);
  const kneeS = scalePoint(safeLandmark(landmarks, kneeIdx), aspectRatio);
  const ankleS = scalePoint(safeLandmark(landmarks, ankleIdx), aspectRatio);

  const axisAtKneeS = getLinePointAtY(hipS, ankleS, kneeS.y);
  const dx = kneeS.x - axisAtKneeS.x;
  const lateralDir = getLateralDirection(hipS, otherHipS, side);
  // Medial collapse moves opposite the lateral direction toward midline.
  const medialOffset = dx * -lateralDir;
  if (medialOffset <= 1e-6) {
    return 0;
  }

  const interior = angleBetweenVectorsDeg(
    vecSub(hipS, kneeS),
    vecSub(ankleS, kneeS)
  );
  return round1(Math.max(0, 180 - interior));
}

function computePelvicDropDeg(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number
): number {
  const leftHip = safeLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_HIP);
  const rightHip = safeLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_HIP);
  const dx = Math.abs((rightHip.x - leftHip.x) * aspectRatio);
  const dy = Math.abs(rightHip.y - leftHip.y);
  if (dx < 1e-8 && dy < 1e-8) return 0;
  return round1(Math.atan2(dy, dx) * (180 / Math.PI));
}

function classifyValgusRisk(peakFppaDeg: number): DynamicValgusRisk {
  if (peakFppaDeg > DYNAMIC_VALGUS_THRESHOLDS.elevatedMinExclusiveDeg) {
    return "elevated";
  }
  if (peakFppaDeg >= DYNAMIC_VALGUS_THRESHOLDS.mildMinDeg) {
    return "mild";
  }
  return "normal";
}

function average(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return round2(values.reduce((sum, v) => sum + v, 0) / values.length);
}

export function createChairStandState(): ChairStandState {
  return {
    phase: "seated",
    reps: 0,
    startedAtMs: null,
    elapsedSec: 0,
    isComplete: false,
    hasReachedStanding: false,
    cycleStartMs: null,
    descentStartMs: null,
    currentKneeFlexionDeg: 0,
    currentTrunkLeanDeg: 0,
    peakTrunkLeanDeg: 0,
    hipShiftAsymmetryPct: 0,
    peakHipShiftAsymmetryPct: 0,
    repDurationsSec: [],
    descentDurationsSec: [],
    kneeAngleHistory: [],
  };
}

export function stepChairStandFrame(
  state: ChairStandState,
  landmarks: readonly NormalizedLandmark[],
  timestampMs: number,
  options: ChairStandOptions = {}
): ChairStandState {
  if (state.isComplete) {
    return state;
  }

  const aspectRatio = safeAspectRatio(options.aspectRatio);
  const durationLimitSec =
    options.durationLimitSec ?? CHAIR_STAND_THRESHOLDS.defaultDurationLimitSec;

  const startedAtMs = state.startedAtMs ?? timestampMs;
  const elapsedSec = round2(Math.max(0, (timestampMs - startedAtMs) / 1000));

  const flexionDeg = computeBilateralFlexionDeg(landmarks, aspectRatio);
  const trunkLeanDeg = computeTrunkLeanDeg(landmarks, aspectRatio);
  const hipShiftPct = computeHipShiftAsymmetryPct(landmarks, aspectRatio);

  const seatedEnter = CHAIR_STAND_THRESHOLDS.seatedFlexionDeg;
  const seatedExit =
    CHAIR_STAND_THRESHOLDS.seatedFlexionDeg - CHAIR_STAND_THRESHOLDS.hysteresisDeg;
  const standingEnter = CHAIR_STAND_THRESHOLDS.standingFlexionDeg;
  const standingExit =
    CHAIR_STAND_THRESHOLDS.standingFlexionDeg + CHAIR_STAND_THRESHOLDS.hysteresisDeg;

  let phase = state.phase;
  let reps = state.reps;
  let hasReachedStanding = state.hasReachedStanding;
  let cycleStartMs = state.cycleStartMs;
  let descentStartMs = state.descentStartMs;
  let repDurationsSec = state.repDurationsSec;
  let descentDurationsSec = state.descentDurationsSec;

  switch (phase) {
    case "seated": {
      if (flexionDeg < seatedExit) {
        phase = "rising";
        cycleStartMs = timestampMs;
      }
      break;
    }
    case "rising": {
      if (flexionDeg <= standingEnter) {
        phase = "standing";
        hasReachedStanding = true;
      } else if (flexionDeg >= seatedEnter) {
        phase = "seated";
        hasReachedStanding = false;
        cycleStartMs = null;
      }
      break;
    }
    case "standing": {
      if (flexionDeg > standingExit) {
        phase = "descending";
        descentStartMs = timestampMs;
      }
      break;
    }
    case "descending": {
      if (flexionDeg >= seatedEnter) {
        if (hasReachedStanding) {
          reps += 1;
          if (cycleStartMs !== null && timestampMs > cycleStartMs) {
            repDurationsSec = [
              ...repDurationsSec,
              round2((timestampMs - cycleStartMs) / 1000),
            ];
          }
          if (descentStartMs !== null && timestampMs > descentStartMs) {
            descentDurationsSec = [
              ...descentDurationsSec,
              round2((timestampMs - descentStartMs) / 1000),
            ];
          }
        }
        phase = "seated";
        hasReachedStanding = false;
        cycleStartMs = null;
        descentStartMs = null;
      } else if (flexionDeg <= standingEnter) {
        phase = "standing";
        descentStartMs = null;
      }
      break;
    }
  }

  const kneeAngleHistory = [...state.kneeAngleHistory, flexionDeg].slice(
    -CHAIR_STAND_THRESHOLDS.historyMaxLength
  );

  return {
    phase,
    reps,
    startedAtMs,
    elapsedSec,
    isComplete: elapsedSec >= durationLimitSec,
    hasReachedStanding,
    cycleStartMs,
    descentStartMs,
    currentKneeFlexionDeg: flexionDeg,
    currentTrunkLeanDeg: trunkLeanDeg,
    peakTrunkLeanDeg: Math.max(state.peakTrunkLeanDeg, trunkLeanDeg),
    hipShiftAsymmetryPct: hipShiftPct,
    peakHipShiftAsymmetryPct: Math.max(state.peakHipShiftAsymmetryPct, hipShiftPct),
    repDurationsSec,
    descentDurationsSec,
    kneeAngleHistory,
  };
}

/**
 * Jones & Rikli / CDC 30-Second Chair Stand Test normative reference bands.
 */
export function getChairStandNormativeBand(
  reps: number,
  age: number,
  sex: PatientSex
): ChairStandNormativeBand {
  let ageBand: string;
  let range: { min: number; max: number };

  if (age < 60) {
    ageBand = "<60";
    range = sex === "male" ? { min: 15, max: 22 } : { min: 13, max: 20 };
  } else if (age <= 64) {
    ageBand = "60-64";
    range = sex === "male" ? { min: 14, max: 19 } : { min: 12, max: 17 };
  } else if (age <= 69) {
    ageBand = "65-69";
    range = sex === "male" ? { min: 12, max: 18 } : { min: 11, max: 16 };
  } else if (age <= 74) {
    ageBand = "70-74";
    range = sex === "male" ? { min: 12, max: 17 } : { min: 10, max: 15 };
  } else if (age <= 79) {
    ageBand = "75-79";
    range = sex === "male" ? { min: 11, max: 17 } : { min: 10, max: 15 };
  } else {
    ageBand = "80+";
    range = sex === "male" ? { min: 10, max: 15 } : { min: 9, max: 14 };
  }

  let classification: ChairStandNormativeClassification;
  if (reps < range.min) {
    classification = "below_average";
  } else if (reps > range.max) {
    classification = "above_average";
  } else {
    classification = "average";
  }

  return { ageBand, min: range.min, max: range.max, classification };
}

export function finalizeChairStandTest(
  state: ChairStandState,
  age: number,
  sex: PatientSex
): ChairStandSummary {
  const normative = getChairStandNormativeBand(state.reps, age, sex);
  const quadWeaknessCue =
    normative.classification === "below_average" ||
    state.peakTrunkLeanDeg >= CHAIR_STAND_THRESHOLDS.weakQuadTrunkLeanDeg ||
    state.peakHipShiftAsymmetryPct >= CHAIR_STAND_THRESHOLDS.weakQuadHipShiftPct;

  return {
    reps: state.reps,
    elapsedSec: state.elapsedSec,
    isComplete: state.isComplete,
    normative,
    avgRepDurationSec: average(state.repDurationsSec),
    avgDescentDurationSec: average(state.descentDurationsSec),
    peakTrunkLeanDeg: state.peakTrunkLeanDeg,
    peakHipShiftAsymmetryPct: state.peakHipShiftAsymmetryPct,
    quadWeaknessCue,
  };
}

export function createDynamicValgusState(): DynamicValgusState {
  return {
    currentRightFppaDeg: 0,
    currentLeftFppaDeg: 0,
    peakRightFppaDeg: 0,
    peakLeftFppaDeg: 0,
    currentPelvicDropDeg: 0,
    maxPelvicDropDeg: 0,
    valgusRisk: "normal",
    trendelenburgFlag: false,
    sampleCount: 0,
    fppaHistory: [],
  };
}

export function stepDynamicValgusFrame(
  state: DynamicValgusState,
  landmarks: readonly NormalizedLandmark[],
  aspectRatio = 1
): DynamicValgusState {
  const aspect = safeAspectRatio(aspectRatio);
  const rightDeg = computeMedialFppaDeg(landmarks, "right", aspect);
  const leftDeg = computeMedialFppaDeg(landmarks, "left", aspect);
  const pelvicDropDeg = computePelvicDropDeg(landmarks, aspect);

  const peakRightFppaDeg = Math.max(state.peakRightFppaDeg, rightDeg);
  const peakLeftFppaDeg = Math.max(state.peakLeftFppaDeg, leftDeg);
  const maxPelvicDropDeg = Math.max(state.maxPelvicDropDeg, pelvicDropDeg);
  const worstPeak = Math.max(peakRightFppaDeg, peakLeftFppaDeg);

  const fppaHistory = [
    ...state.fppaHistory,
    { rightDeg, leftDeg, pelvicDropDeg },
  ].slice(-DYNAMIC_VALGUS_THRESHOLDS.historyMaxLength);

  return {
    currentRightFppaDeg: rightDeg,
    currentLeftFppaDeg: leftDeg,
    peakRightFppaDeg,
    peakLeftFppaDeg,
    currentPelvicDropDeg: pelvicDropDeg,
    maxPelvicDropDeg,
    valgusRisk: classifyValgusRisk(worstPeak),
    trendelenburgFlag:
      maxPelvicDropDeg >= DYNAMIC_VALGUS_THRESHOLDS.trendelenburgDropMinDeg,
    sampleCount: state.sampleCount + 1,
    fppaHistory,
  };
}

export function finalizeDynamicValgusTest(
  state: DynamicValgusState
): DynamicValgusSummary {
  const worstPeakFppaDeg = Math.max(state.peakRightFppaDeg, state.peakLeftFppaDeg);
  return {
    peakRightFppaDeg: state.peakRightFppaDeg,
    peakLeftFppaDeg: state.peakLeftFppaDeg,
    worstPeakFppaDeg,
    maxPelvicDropDeg: state.maxPelvicDropDeg,
    valgusRisk: state.valgusRisk,
    trendelenburgFlag: state.trendelenburgFlag,
    sampleCount: state.sampleCount,
  };
}

function makeEmptyLandmarks(): NormalizedLandmark[] {
  return Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.9,
  }));
}

/**
 * Generates an animated Chair Stand frame in anterior view.
 * - `healthy`: ~2.0 s/rep cycle, low trunk lean (~14 deg), minimal hip shift.
 * - `weak_quad`: ~3.4 s/rep cycle, high trunk lean (~34 deg), noticeable hip shift.
 */
export function generateChairStandFrame(
  tSec: number,
  profile: ChairStandDemoProfile
): NormalizedLandmark[] {
  const period = profile === "healthy" ? 2.0 : 3.4;
  const u = (((tSec % period) + period) % period) / period;

  // s = 0 (seated, 88 deg flexion) -> s = 1 (standing, 8 deg flexion).
  let s: number;
  if (u < 0.4) {
    s = 0.5 * (1 - Math.cos(Math.PI * (u / 0.4)));
  } else if (u < 0.52) {
    s = 1;
  } else if (u < 0.92) {
    s = 0.5 * (1 + Math.cos(Math.PI * ((u - 0.52) / 0.4)));
  } else {
    s = 0;
  }

  const flexionDeg = 88 - s * 80;
  const halfRad = ((flexionDeg / 2) * Math.PI) / 180;
  const segLen = 0.24;

  // Mid-transition effort peaks during rise and descent.
  const effort = Math.sin(Math.PI * s);
  const maxTrunkLeanDeg = profile === "healthy" ? 14 : 34;
  const trunkLeanDeg = 2 + (maxTrunkLeanDeg - 2) * effort;
  const leanRad = (trunkLeanDeg * Math.PI) / 180;
  const hipShiftX = profile === "healthy" ? 0.004 * effort : 0.045 * effort;

  const rightAnkle: Point2D = { x: 0.39, y: 0.86 };
  const leftAnkle: Point2D = { x: 0.61, y: 0.86 };

  const rightKnee: Point2D = {
    x: rightAnkle.x - segLen * Math.sin(halfRad),
    y: rightAnkle.y - segLen * Math.cos(halfRad),
  };
  const leftKnee: Point2D = {
    x: leftAnkle.x + segLen * Math.sin(halfRad),
    y: leftAnkle.y - segLen * Math.cos(halfRad),
  };

  const baseHipY = rightKnee.y - segLen * Math.cos(halfRad);
  const rightHip: Point2D = {
    x: rightAnkle.x + hipShiftX,
    y: baseHipY,
  };
  const leftHip: Point2D = {
    x: leftAnkle.x + hipShiftX,
    y: baseHipY,
  };

  const midHip = midpoint(rightHip, leftHip);
  const torsoLen = 0.25;
  const midShoulder: Point2D = {
    x: midHip.x + torsoLen * Math.sin(leanRad),
    y: midHip.y - torsoLen * Math.cos(leanRad),
  };

  const landmarks = makeEmptyLandmarks();
  const assign = (idx: number, p: Point2D, visibility = 0.96) => {
    landmarks[idx] = { x: round4(p.x), y: round4(p.y), z: 0, visibility };
  };

  assign(POSE_LANDMARK_INDEX.NOSE, {
    x: midShoulder.x,
    y: midShoulder.y - 0.08,
  });
  assign(POSE_LANDMARK_INDEX.RIGHT_SHOULDER, {
    x: midShoulder.x - 0.13,
    y: midShoulder.y,
  });
  assign(POSE_LANDMARK_INDEX.LEFT_SHOULDER, {
    x: midShoulder.x + 0.13,
    y: midShoulder.y,
  });
  assign(POSE_LANDMARK_INDEX.RIGHT_HIP, rightHip, 0.98);
  assign(POSE_LANDMARK_INDEX.LEFT_HIP, leftHip, 0.98);
  assign(POSE_LANDMARK_INDEX.RIGHT_KNEE, rightKnee, 0.98);
  assign(POSE_LANDMARK_INDEX.LEFT_KNEE, leftKnee, 0.98);
  assign(POSE_LANDMARK_INDEX.RIGHT_ANKLE, rightAnkle, 0.97);
  assign(POSE_LANDMARK_INDEX.LEFT_ANKLE, leftAnkle, 0.97);
  assign(POSE_LANDMARK_INDEX.RIGHT_HEEL, { x: 0.38, y: 0.89 }, 0.94);
  assign(POSE_LANDMARK_INDEX.LEFT_HEEL, { x: 0.62, y: 0.89 }, 0.94);
  assign(POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX, { x: 0.36, y: 0.92 }, 0.94);
  assign(POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX, { x: 0.64, y: 0.92 }, 0.94);

  return landmarks;
}

/**
 * Generates an animated anterior mini-squat frame.
 * - `neutral`: aligned knees (FPPA = 0 deg) and level pelvis (0 deg drop).
 * - `valgus_pelvic_drop`: medial collapse FPPA > 15 deg and pelvic drop >= 4 deg.
 */
export function generateMiniSquatFrame(
  tSec: number,
  profile: MiniSquatDemoProfile
): NormalizedLandmark[] {
  const period = 2.4;
  // s = 0 upright standing, s = 1 bottom of mini-squat.
  const s = 0.5 * (1 - Math.cos((2 * Math.PI * tSec) / period));

  const hipBaseY = 0.3 + 0.08 * s;
  const kneeY = 0.57 + 0.04 * s;
  const ankleY = 0.84;

  const isFault = profile === "valgus_pelvic_drop";
  const pelvicDropOffset = isFault ? 0.032 * s : 0;
  const valgusShiftX = isFault ? 0.055 * s : 0;

  const rightHip: Point2D = { x: 0.39, y: hipBaseY };
  const leftHip: Point2D = { x: 0.61, y: hipBaseY + pelvicDropOffset };

  const rightAnkle: Point2D = { x: 0.39, y: ankleY };
  const leftAnkle: Point2D = { x: 0.61, y: ankleY };

  const rightKnee: Point2D = { x: 0.39 + valgusShiftX, y: kneeY };
  const leftKnee: Point2D = { x: 0.61 - valgusShiftX, y: kneeY };

  const midHip = midpoint(rightHip, leftHip);
  const landmarks = makeEmptyLandmarks();
  const assign = (idx: number, p: Point2D, visibility = 0.97) => {
    landmarks[idx] = { x: round4(p.x), y: round4(p.y), z: 0, visibility };
  };

  assign(POSE_LANDMARK_INDEX.NOSE, { x: midHip.x, y: midHip.y - 0.25 });
  assign(POSE_LANDMARK_INDEX.RIGHT_SHOULDER, {
    x: midHip.x - 0.14,
    y: midHip.y - 0.17,
  });
  assign(POSE_LANDMARK_INDEX.LEFT_SHOULDER, {
    x: midHip.x + 0.14,
    y: midHip.y - 0.17 + pelvicDropOffset * 0.4,
  });
  assign(POSE_LANDMARK_INDEX.RIGHT_HIP, rightHip, 0.99);
  assign(POSE_LANDMARK_INDEX.LEFT_HIP, leftHip, 0.99);
  assign(POSE_LANDMARK_INDEX.RIGHT_KNEE, rightKnee, 0.99);
  assign(POSE_LANDMARK_INDEX.LEFT_KNEE, leftKnee, 0.99);
  assign(POSE_LANDMARK_INDEX.RIGHT_ANKLE, rightAnkle, 0.98);
  assign(POSE_LANDMARK_INDEX.LEFT_ANKLE, leftAnkle, 0.98);
  assign(POSE_LANDMARK_INDEX.RIGHT_HEEL, { x: 0.38, y: 0.88 }, 0.94);
  assign(POSE_LANDMARK_INDEX.LEFT_HEEL, { x: 0.62, y: 0.88 }, 0.94);
  assign(POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX, { x: 0.36, y: 0.91 }, 0.94);
  assign(POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX, { x: 0.64, y: 0.91 }, 0.94);

  return landmarks;
}
