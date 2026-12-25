/**
 * Pure real-time Knee OA exercise coaching state machine with bilingual cues (EN/TH).
 * Supports 4 core exercises aligned with exercises_v2.json.
 * Zero browser globals and zero MediaPipe runtime imports.
 */

import {
  POSE_LANDMARK_INDEX,
  angleBetweenVectorsDeg,
  type LegSide,
  type NormalizedLandmark,
  type Point2D,
} from "./kneeAlignment";

export type CoachExerciseId =
  | "ex_ckc_sit_to_stand"
  | "ex_ckc_wall_mini_squat"
  | "ex_knee_slr"
  | "ex_knee_heel_slide";

export type CoachWarningCode =
  | "valgus"
  | "too_fast_descent"
  | "too_deep"
  | "extension_lag"
  | "forced_flexion";

export type CoachCameraView = "anterior" | "sagittal";

export interface CoachExerciseSpec {
  id: CoachExerciseId;
  tier: 1 | 2 | 3 | 4;
  name_en: string;
  name_th: string;
  dosage_en: string;
  dosage_th: string;
  cameraView: CoachCameraView;
  targetReps: number;
  precaution_en: string;
  precaution_th: string;
}

export interface CoachState {
  exerciseId: CoachExerciseId;
  targetReps: number;
  reps: number;
  inRep: boolean;
  /** Internal phase tracker for hysteresis across sit-to-stand and rep cycles. */
  phase: "start" | "rising" | "peak" | "descending";
  startedAtMs: number | null;
  elapsedSec: number;
  descentStartMs: number | null;
  currentAngleDeg: number;
  secondaryAngleDeg: number;
  peakAngleDeg: number;
  activeWarning: CoachWarningCode | null;
  warningCounts: Record<CoachWarningCode, number>;
  warningFrames: number;
  totalFrames: number;
  form_score_pct: number;
  lastSpeechText_en: string;
  lastSpeechText_th: string;
  speechEventId: number;
  isComplete: boolean;
}

export interface CoachSessionSummary {
  exerciseId: CoachExerciseId;
  reps: number;
  targetReps: number;
  isComplete: boolean;
  elapsedSec: number;
  peakAngleDeg: number;
  form_score_pct: number;
  totalWarnings: number;
  warningCounts: Record<CoachWarningCode, number>;
  summary_en: string;
  summary_th: string;
}

export const COACH_EXERCISES: Record<CoachExerciseId, CoachExerciseSpec> = {
  ex_ckc_sit_to_stand: {
    id: "ex_ckc_sit_to_stand",
    tier: 3,
    name_en: "Controlled Sit-to-Stand (Chair Squat)",
    name_th: "ฝึกลุกขึ้นยืนและค่อยๆ นั่งลงบนเก้าอี้แบบควบคุมจังหวะ",
    dosage_en: "8-10 reps x 2-3 sets (3-second slow descent)",
    dosage_th: "8-10 ครั้ง x 2-3 เซต (ค่อยๆ นั่งลง 3 วินาที)",
    cameraView: "anterior",
    targetReps: 10,
    precaution_en:
      "Use a cushion to raise seat height if pain > 3/10; keep knees aligned over second toe",
    precaution_th:
      "รองเบาะเพิ่มความสูงเก้าอี้หากปวดเกิน 3/10 และรักษาแนวเข่าให้ตรงกับนิ้วเท้าที่สอง",
  },
  ex_ckc_wall_mini_squat: {
    id: "ex_ckc_wall_mini_squat",
    tier: 3,
    name_en: "Wall-Supported Mini-Squat (0° to 45°)",
    name_th: "ยืนพิงกำแพงย่อเข่าตื้นๆ (0-45 องศา)",
    dosage_en: "10 reps x 2-3 sets (optional 5-sec isometric hold at 30 deg)",
    dosage_th: "10 ครั้ง x 2-3 เซต (เลือกเกร็งค้าง 5 วินาทีที่ 30 องศา)",
    cameraView: "anterior",
    targetReps: 10,
    precaution_en:
      "Do not squat deeper than 45 degrees; shift feet slightly forward to reduce anterior knee shear",
    precaution_th:
      "ไม่ควรย่อเข่าลึกเกิน 45 องศา และวางเท้าไปด้านหน้าเล็กน้อยเพื่อลดแรงเฉือนหน้าเข่า",
  },
  ex_knee_slr: {
    id: "ex_knee_slr",
    tier: 2,
    name_en: "Straight Leg Raise (SLR)",
    name_th: "นอนหงายยกขาเหยียดตรง",
    dosage_en: "10 reps x 2-3 sets, lift to 45 degrees slowly",
    dosage_th: "10 ครั้ง x 2-3 เซต ยกขาช้าๆ ถึง 45 องศา",
    cameraView: "sagittal",
    targetReps: 10,
    precaution_en:
      "Lock knee straight first; if extension lag appears, regress to Quad Set",
    precaution_th:
      "เกร็งเข่าเหยียดตรงก่อนยก หากเข่างอหรือเหยียดไม่สุดให้ลดกลับไปฝึกท่าเกร็งกล้ามเนื้อต้นขา",
  },
  ex_knee_heel_slide: {
    id: "ex_knee_heel_slide",
    tier: 1,
    name_en: "Supine Heel Slides (Gentle Knee Flexion)",
    name_th: "นอนหงายลากส้นเท้าเข้าหาตัวเบาๆ",
    dosage_en: "10-15 slow reps, 2 sets/day within pain-free arc",
    dosage_th: "10-15 ครั้งช้าๆ 2 เซต/วัน ในช่วงที่ไม่มีอาการปวด",
    cameraView: "sagittal",
    targetReps: 10,
    precaution_en:
      "Do not force end-range flexion if joint effusion feels tight",
    precaution_th: "ไม่ควรฝืนงอเข่าจนสุดช่วงหากรู้สึกตึงหรือมีน้ำในข้อเข่า",
  },
};

export const COACH_THRESHOLDS = {
  sitToStandSeatedDeg: 65,
  sitToStandStandingDeg: 28,
  sitToStandValgusDeg: 12,
  sitToStandMinDescentSec: 1.8,
  miniSquatEnterDeg: 25,
  miniSquatReturnDeg: 14,
  miniSquatTooDeepDeg: 45,
  miniSquatValgusDeg: 12,
  slrLiftEnterDeg: 35,
  slrLiftReturnDeg: 12,
  slrLagFlexionDeg: 12,
  slrLiftActiveMinDeg: 15,
  heelSlideFlexEnterDeg: 60,
  heelSlideReturnDeg: 25,
  heelSlideMaxSafeDeg: 125,
} as const;

const WARNING_SPEECH: Record<CoachWarningCode, { en: string; th: string }> = {
  valgus: {
    en: "Keep your knees aligned outward over your toes.",
    th: "ดันเข่าให้อยู่แนวเดียวกับปลายเท้า อย่าให้เข่าบิดเข้าด้านใน",
  },
  too_fast_descent: {
    en: "Lower yourself slowly with at least two seconds of control.",
    th: "ค่อยๆ นั่งลงอย่างช้าๆ และควบคุมจังหวะอย่างน้อย 2 วินาที",
  },
  too_deep: {
    en: "Stop at forty-five degrees to protect your knee joint.",
    th: "ย่อเข่าไม่เกิน 45 องศาเพื่อลดแรงกดที่ข้อเข่า",
  },
  extension_lag: {
    en: "Keep your knee straight and locked while lifting your leg.",
    th: "เหยียดเข่าให้ตรงค้างไว้ตลอดขณะที่ยกขาขึ้น",
  },
  forced_flexion: {
    en: "Ease back slightly and stay within a comfortable knee bend.",
    th: "ผ่อนแรงลงเล็กน้อยและงอเข่าเท่าที่ไม่รู้สึกตึงหรือปวด",
  },
};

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

function selectActiveSide(landmarks: readonly NormalizedLandmark[]): LegSide {
  const left = getLegIndices("left");
  const right = getLegIndices("right");
  const leftVis =
    (landmarks[left.hip]?.visibility ?? 0) +
    (landmarks[left.knee]?.visibility ?? 0) +
    (landmarks[left.ankle]?.visibility ?? 0);
  const rightVis =
    (landmarks[right.hip]?.visibility ?? 0) +
    (landmarks[right.knee]?.visibility ?? 0) +
    (landmarks[right.ankle]?.visibility ?? 0);
  return leftVis > rightVis ? "left" : "right";
}

function computeLegFlexionDeg(
  landmarks: readonly NormalizedLandmark[],
  side: LegSide,
  aspectRatio: number
): { flexionDeg: number; visibility: number } {
  const idx = getLegIndices(side);
  const hip = safeLandmark(landmarks, idx.hip);
  const knee = safeLandmark(landmarks, idx.knee);
  const ankle = safeLandmark(landmarks, idx.ankle);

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

function computeMaxFppaDeg(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number
): number {
  const oneSide = (side: LegSide): number => {
    const idx = getLegIndices(side);
    const otherHipIdx =
      side === "left"
        ? POSE_LANDMARK_INDEX.RIGHT_HIP
        : POSE_LANDMARK_INDEX.LEFT_HIP;
    const hipS = scalePoint(safeLandmark(landmarks, idx.hip), aspectRatio);
    const otherHipS = scalePoint(safeLandmark(landmarks, otherHipIdx), aspectRatio);
    const kneeS = scalePoint(safeLandmark(landmarks, idx.knee), aspectRatio);
    const ankleS = scalePoint(safeLandmark(landmarks, idx.ankle), aspectRatio);

    const axisAtKneeS = getLinePointAtY(hipS, ankleS, kneeS.y);
    const dx = kneeS.x - axisAtKneeS.x;
    const lateralDir = getLateralDirection(hipS, otherHipS, side);
    if (dx * -lateralDir <= 1e-6) {
      return 0;
    }
    const interior = angleBetweenVectorsDeg(
      vecSub(hipS, kneeS),
      vecSub(ankleS, kneeS)
    );
    return Math.max(0, 180 - interior);
  };

  return round1(Math.max(oneSide("right"), oneSide("left")));
}

function computeSlrElevationDeg(
  landmarks: readonly NormalizedLandmark[],
  side: LegSide,
  aspectRatio: number
): number {
  const idx = getLegIndices(side);
  const hip = scalePoint(safeLandmark(landmarks, idx.hip), aspectRatio);
  const ankle = scalePoint(safeLandmark(landmarks, idx.ankle), aspectRatio);
  const dx = Math.abs(ankle.x - hip.x);
  // Smaller screen y means ankle is lifted above hip level.
  const dy = hip.y - ankle.y;
  if (dy <= 0) return 0;
  return round1(Math.atan2(dy, Math.max(dx, 1e-6)) * (180 / Math.PI));
}

function createEmptyWarningCounts(): Record<CoachWarningCode, number> {
  return {
    valgus: 0,
    too_fast_descent: 0,
    too_deep: 0,
    extension_lag: 0,
    forced_flexion: 0,
  };
}

function computeFormScore(
  warningCounts: Record<CoachWarningCode, number>,
  warningFrames: number,
  totalFrames: number
): number {
  const totalEvents = Object.values(warningCounts).reduce((sum, n) => sum + n, 0);
  if (totalEvents === 0 && warningFrames === 0) {
    return 100;
  }
  const warningRatio = totalFrames > 0 ? warningFrames / totalFrames : 0;
  return Math.round(clamp(100 - totalEvents * 8 - warningRatio * 35, 0, 100));
}

export function createCoachState(
  exerciseId: CoachExerciseId,
  targetReps?: number
): CoachState {
  const resolvedTarget = Math.max(
    1,
    Math.round(targetReps ?? COACH_EXERCISES[exerciseId].targetReps)
  );
  return {
    exerciseId,
    targetReps: resolvedTarget,
    reps: 0,
    inRep: false,
    phase: "start",
    startedAtMs: null,
    elapsedSec: 0,
    descentStartMs: null,
    currentAngleDeg: 0,
    secondaryAngleDeg: 0,
    peakAngleDeg: 0,
    activeWarning: null,
    warningCounts: createEmptyWarningCounts(),
    warningFrames: 0,
    totalFrames: 0,
    form_score_pct: 100,
    lastSpeechText_en: "",
    lastSpeechText_th: "",
    speechEventId: 0,
    isComplete: false,
  };
}

export function stepCoachFrame(
  state: CoachState,
  landmarks: readonly NormalizedLandmark[],
  timestampMs: number,
  aspectRatio = 1
): CoachState {
  if (state.isComplete) {
    return state;
  }

  const aspect = safeAspectRatio(aspectRatio);
  const startedAtMs = state.startedAtMs ?? timestampMs;
  const elapsedSec = round2(Math.max(0, (timestampMs - startedAtMs) / 1000));
  const totalFrames = state.totalFrames + 1;

  let reps = state.reps;
  let inRep = state.inRep;
  let phase = state.phase;
  let descentStartMs = state.descentStartMs;
  let currentAngleDeg = 0;
  let secondaryAngleDeg = 0;
  let detectedWarning: CoachWarningCode | null = null;
  let eventWarning: CoachWarningCode | null = null;
  let repCompletedThisFrame = false;

  switch (state.exerciseId) {
    case "ex_ckc_sit_to_stand": {
      const flexionDeg = computeBilateralFlexionDeg(landmarks, aspect);
      const maxFppaDeg = computeMaxFppaDeg(landmarks, aspect);
      currentAngleDeg = flexionDeg;
      secondaryAngleDeg = maxFppaDeg;

      if (maxFppaDeg > COACH_THRESHOLDS.sitToStandValgusDeg) {
        detectedWarning = "valgus";
      }

      if (phase === "start") {
        if (flexionDeg < COACH_THRESHOLDS.sitToStandSeatedDeg - 4) {
          phase = "rising";
          inRep = true;
        }
      } else if (phase === "rising") {
        if (flexionDeg <= COACH_THRESHOLDS.sitToStandStandingDeg) {
          phase = "peak";
        } else if (flexionDeg >= COACH_THRESHOLDS.sitToStandSeatedDeg) {
          phase = "start";
          inRep = false;
        }
      } else if (phase === "peak") {
        if (flexionDeg > COACH_THRESHOLDS.sitToStandStandingDeg + 4) {
          phase = "descending";
          descentStartMs = timestampMs;
        }
      } else if (phase === "descending") {
        if (flexionDeg >= COACH_THRESHOLDS.sitToStandSeatedDeg) {
          reps += 1;
          repCompletedThisFrame = true;
          if (descentStartMs !== null) {
            const descentSec = (timestampMs - descentStartMs) / 1000;
            if (
              descentSec > 0.05 &&
              descentSec < COACH_THRESHOLDS.sitToStandMinDescentSec
            ) {
              eventWarning = "too_fast_descent";
            }
          }
          phase = "start";
          inRep = false;
          descentStartMs = null;
        } else if (flexionDeg <= COACH_THRESHOLDS.sitToStandStandingDeg) {
          phase = "peak";
          descentStartMs = null;
        }
      }
      break;
    }

    case "ex_ckc_wall_mini_squat": {
      const flexionDeg = computeBilateralFlexionDeg(landmarks, aspect);
      const maxFppaDeg = computeMaxFppaDeg(landmarks, aspect);
      currentAngleDeg = flexionDeg;
      secondaryAngleDeg = maxFppaDeg;

      if (flexionDeg > COACH_THRESHOLDS.miniSquatTooDeepDeg) {
        detectedWarning = "too_deep";
      } else if (maxFppaDeg > COACH_THRESHOLDS.miniSquatValgusDeg) {
        detectedWarning = "valgus";
      }

      if (!inRep && flexionDeg >= COACH_THRESHOLDS.miniSquatEnterDeg) {
        inRep = true;
        phase = "peak";
      } else if (inRep && flexionDeg <= COACH_THRESHOLDS.miniSquatReturnDeg) {
        reps += 1;
        repCompletedThisFrame = true;
        inRep = false;
        phase = "start";
      }
      break;
    }

    case "ex_knee_slr": {
      const side = selectActiveSide(landmarks);
      const elevationDeg = computeSlrElevationDeg(landmarks, side, aspect);
      const legFlex = round1(computeLegFlexionDeg(landmarks, side, aspect).flexionDeg);
      currentAngleDeg = elevationDeg;
      secondaryAngleDeg = legFlex;

      if (
        (inRep || elevationDeg >= COACH_THRESHOLDS.slrLiftActiveMinDeg) &&
        legFlex > COACH_THRESHOLDS.slrLagFlexionDeg
      ) {
        detectedWarning = "extension_lag";
      }

      if (!inRep && elevationDeg >= COACH_THRESHOLDS.slrLiftEnterDeg) {
        inRep = true;
        phase = "peak";
      } else if (inRep && elevationDeg <= COACH_THRESHOLDS.slrLiftReturnDeg) {
        reps += 1;
        repCompletedThisFrame = true;
        inRep = false;
        phase = "start";
      }
      break;
    }

    case "ex_knee_heel_slide": {
      const side = selectActiveSide(landmarks);
      const flexionDeg = round1(
        computeLegFlexionDeg(landmarks, side, aspect).flexionDeg
      );
      currentAngleDeg = flexionDeg;
      secondaryAngleDeg = 0;

      if (flexionDeg > COACH_THRESHOLDS.heelSlideMaxSafeDeg) {
        detectedWarning = "forced_flexion";
      }

      if (!inRep && flexionDeg >= COACH_THRESHOLDS.heelSlideFlexEnterDeg) {
        inRep = true;
        phase = "peak";
      } else if (inRep && flexionDeg <= COACH_THRESHOLDS.heelSlideReturnDeg) {
        reps += 1;
        repCompletedThisFrame = true;
        inRep = false;
        phase = "start";
      }
      break;
    }
  }

  const warningCounts = { ...state.warningCounts };
  const nextActiveWarning = eventWarning ?? detectedWarning;
  const hasAnyWarningThisFrame = nextActiveWarning !== null;
  const warningFrames = state.warningFrames + (hasAnyWarningThisFrame ? 1 : 0);

  let speechEventId = state.speechEventId;
  let lastSpeechText_en = state.lastSpeechText_en;
  let lastSpeechText_th = state.lastSpeechText_th;

  // Record discrete warning transitions so counters and TTS never spam frame-by-frame.
  const isNewContinuousWarning =
    detectedWarning !== null && detectedWarning !== state.activeWarning;
  if (isNewContinuousWarning && detectedWarning !== null) {
    warningCounts[detectedWarning] += 1;
  }
  if (eventWarning !== null) {
    warningCounts[eventWarning] += 1;
  }

  const isComplete = reps >= state.targetReps;
  const justCompletedSet = isComplete && !state.isComplete;

  if (justCompletedSet) {
    speechEventId += 1;
    lastSpeechText_en = `Great job. Set complete with ${reps} repetitions.`;
    lastSpeechText_th = `ยอดเยี่ยม ทำครบ ${reps} ครั้งเรียบร้อยแล้ว`;
  } else if (eventWarning !== null) {
    speechEventId += 1;
    lastSpeechText_en = WARNING_SPEECH[eventWarning].en;
    lastSpeechText_th = WARNING_SPEECH[eventWarning].th;
  } else if (isNewContinuousWarning && detectedWarning !== null) {
    speechEventId += 1;
    lastSpeechText_en = WARNING_SPEECH[detectedWarning].en;
    lastSpeechText_th = WARNING_SPEECH[detectedWarning].th;
  } else if (repCompletedThisFrame) {
    speechEventId += 1;
    lastSpeechText_en = `Repetition ${reps} of ${state.targetReps}.`;
    lastSpeechText_th = `ครั้งที่ ${reps} จาก ${state.targetReps}`;
  }

  const peakAngleDeg = Math.max(state.peakAngleDeg, currentAngleDeg);
  const form_score_pct = computeFormScore(warningCounts, warningFrames, totalFrames);

  return {
    exerciseId: state.exerciseId,
    targetReps: state.targetReps,
    reps,
    inRep,
    phase,
    startedAtMs,
    elapsedSec,
    descentStartMs,
    currentAngleDeg,
    secondaryAngleDeg,
    peakAngleDeg,
    activeWarning: nextActiveWarning,
    warningCounts,
    warningFrames,
    totalFrames,
    form_score_pct,
    lastSpeechText_en,
    lastSpeechText_th,
    speechEventId,
    isComplete,
  };
}

export function buildCoachSessionSummary(state: CoachState): CoachSessionSummary {
  const totalWarnings = Object.values(state.warningCounts).reduce(
    (sum, n) => sum + n,
    0
  );
  const spec = COACH_EXERCISES[state.exerciseId];
  const summary_en = `${spec.name_en}: ${state.reps}/${state.targetReps} reps, form score ${state.form_score_pct}%, ${totalWarnings} form cue(s).`;
  const summary_th = `${spec.name_th}: ทำได้ ${state.reps}/${state.targetReps} ครั้ง คะแนนท่าทาง ${state.form_score_pct}% แจ้งเตือนปรับท่า ${totalWarnings} ครั้ง`;

  return {
    exerciseId: state.exerciseId,
    reps: state.reps,
    targetReps: state.targetReps,
    isComplete: state.isComplete,
    elapsedSec: state.elapsedSec,
    peakAngleDeg: state.peakAngleDeg,
    form_score_pct: state.form_score_pct,
    totalWarnings,
    warningCounts: { ...state.warningCounts },
    summary_en,
    summary_th,
  };
}

function makeEmptyLandmarks(defaultVisibility = 0.55): NormalizedLandmark[] {
  return Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: defaultVisibility,
  }));
}

function setLandmark(
  landmarks: NormalizedLandmark[],
  index: number,
  p: Point2D,
  visibility = 0.97
): void {
  landmarks[index] = {
    x: round4(p.x),
    y: round4(p.y),
    z: 0,
    visibility,
  };
}

/**
 * Generates deterministic motion frames for all 4 supported exercises.
 * When `injectError` is true, triggers that exercise's primary safety warning.
 */
export function generateExerciseCoachFrame(
  exerciseId: CoachExerciseId,
  tSec: number,
  injectError: boolean
): NormalizedLandmark[] {
  const landmarks = makeEmptyLandmarks();

  switch (exerciseId) {
    case "ex_ckc_sit_to_stand": {
      // Normal uses a controlled linear descent (~2.0s crossing 32->65 deg, zero warnings);
      // fault uses a rapid ~0.4s drop + medial knee valgus collapse (>12 deg FPPA).
      const period = injectError ? 2.6 : 6.4;
      const tMod = ((tSec % period) + period) % period;
      let s: number;
      if (injectError) {
        const u = tMod / period;
        if (u < 0.34) {
          s = 0.5 * (1 - Math.cos(Math.PI * (u / 0.34)));
        } else if (u < 0.44) {
          s = 1;
        } else if (u < 0.8) {
          s = 0.5 * (1 + Math.cos(Math.PI * ((u - 0.44) / 0.36)));
        } else {
          s = 0;
        }
      } else {
        // Rise 0..1.2s, brief stand 1.2..1.4s, slow linear descent 1.4..6.2s, pause 6.2..6.4s.
        if (tMod < 1.2) {
          s = 0.5 * (1 - Math.cos(Math.PI * (tMod / 1.2)));
        } else if (tMod < 1.4) {
          s = 1;
        } else if (tMod < 6.2) {
          s = 1 - (tMod - 1.4) / 4.8;
        } else {
          s = 0;
        }
      }

      const flexionDeg = injectError ? 80 - s * 62 : 88 - s * 80;
      const halfRad = ((flexionDeg / 2) * Math.PI) / 180;
      const segLen = 0.24;
      const rightAnkle: Point2D = { x: 0.39, y: 0.86 };
      const leftAnkle: Point2D = { x: 0.61, y: 0.86 };

      let rightKnee: Point2D;
      let leftKnee: Point2D;
      let hipY: number;

      if (injectError) {
        // Collapse knees medially (never crossing midline) while keeping exact flexionDeg.
        const valgus = Math.min(0.088, segLen * Math.sin(halfRad));
        const dySeg = valgus / Math.max(Math.tan(halfRad), 1e-4);
        rightKnee = { x: rightAnkle.x + valgus, y: rightAnkle.y - dySeg };
        leftKnee = { x: leftAnkle.x - valgus, y: leftAnkle.y - dySeg };
        hipY = rightKnee.y - dySeg;
      } else {
        rightKnee = {
          x: rightAnkle.x - segLen * Math.sin(halfRad),
          y: rightAnkle.y - segLen * Math.cos(halfRad),
        };
        leftKnee = {
          x: leftAnkle.x + segLen * Math.sin(halfRad),
          y: leftAnkle.y - segLen * Math.cos(halfRad),
        };
        hipY = rightKnee.y - segLen * Math.cos(halfRad);
      }

      const rightHip: Point2D = { x: rightAnkle.x, y: hipY };
      const leftHip: Point2D = { x: leftAnkle.x, y: hipY };

      setLandmark(landmarks, POSE_LANDMARK_INDEX.NOSE, { x: 0.5, y: hipY - 0.3 });
      setLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_SHOULDER, {
        x: 0.37,
        y: hipY - 0.22,
      });
      setLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_SHOULDER, {
        x: 0.63,
        y: hipY - 0.22,
      });
      setLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_HIP, rightHip, 0.98);
      setLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_HIP, leftHip, 0.98);
      setLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_KNEE, rightKnee, 0.98);
      setLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_KNEE, leftKnee, 0.98);
      setLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_ANKLE, rightAnkle, 0.97);
      setLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_ANKLE, leftAnkle, 0.97);
      return landmarks;
    }

    case "ex_ckc_wall_mini_squat": {
      const period = 3.2;
      const s = 0.5 * (1 - Math.cos((2 * Math.PI * tSec) / period));
      // Normal squats 6..36 deg; fault drops too deep 6..58 deg (> 45 deg warning).
      const flexionDeg = injectError ? 6 + 52 * s : 6 + 30 * s;
      const halfRad = ((flexionDeg / 2) * Math.PI) / 180;
      const segLen = 0.25;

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
      const hipY = rightKnee.y - segLen * Math.cos(halfRad);

      setLandmark(landmarks, POSE_LANDMARK_INDEX.NOSE, { x: 0.5, y: hipY - 0.28 });
      setLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_SHOULDER, {
        x: 0.36,
        y: hipY - 0.2,
      });
      setLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_SHOULDER, {
        x: 0.64,
        y: hipY - 0.2,
      });
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.RIGHT_HIP,
        { x: rightAnkle.x, y: hipY },
        0.98
      );
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.LEFT_HIP,
        { x: leftAnkle.x, y: hipY },
        0.98
      );
      setLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_KNEE, rightKnee, 0.98);
      setLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_KNEE, leftKnee, 0.98);
      setLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_ANKLE, rightAnkle, 0.97);
      setLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_ANKLE, leftAnkle, 0.97);
      return landmarks;
    }

    case "ex_knee_slr": {
      const period = 3.0;
      const s = 0.5 * (1 - Math.cos((2 * Math.PI * tSec) / period));
      const elevRad = ((4 + 40 * s) * Math.PI) / 180;
      const kneeLagRad = injectError ? ((26 * s) * Math.PI) / 180 : 0;
      const femurLen = 0.22;
      const tibiaLen = 0.22;

      const hip: Point2D = { x: 0.36, y: 0.72 };
      // Thigh lifts slightly higher when knee bends so ankle trails in extension lag.
      const thighAngle = elevRad + kneeLagRad * 0.5;
      const tibiaAngle = thighAngle - kneeLagRad;
      const knee: Point2D = {
        x: hip.x + femurLen * Math.cos(thighAngle),
        y: hip.y - femurLen * Math.sin(thighAngle),
      };
      const ankle: Point2D = {
        x: knee.x + tibiaLen * Math.cos(tibiaAngle),
        y: knee.y - tibiaLen * Math.sin(tibiaAngle),
      };

      setLandmark(landmarks, POSE_LANDMARK_INDEX.NOSE, { x: 0.1, y: 0.66 }, 0.95);
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.RIGHT_SHOULDER,
        { x: 0.18, y: 0.7 },
        0.96
      );
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.LEFT_SHOULDER,
        { x: 0.18, y: 0.71 },
        0.62
      );
      setLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_HIP, hip, 0.99);
      setLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_KNEE, knee, 0.99);
      setLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_ANKLE, ankle, 0.98);
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.RIGHT_HEEL,
        { x: ankle.x - 0.01, y: ankle.y + 0.025 },
        0.95
      );
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX,
        { x: ankle.x + 0.03, y: ankle.y - 0.05 },
        0.95
      );

      // Resting opposite leg with lower visibility.
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.LEFT_HIP,
        { x: 0.36, y: 0.73 },
        0.6
      );
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.LEFT_KNEE,
        { x: 0.56, y: 0.73 },
        0.6
      );
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.LEFT_ANKLE,
        { x: 0.76, y: 0.73 },
        0.58
      );
      return landmarks;
    }

    case "ex_knee_heel_slide": {
      const period = 3.4;
      const s = 0.5 * (1 - Math.cos((2 * Math.PI * tSec) / period));
      // Normal flexes 12..102 deg; fault forces end-range flexion 12..136 deg (> 125 deg).
      const flexionDeg = injectError ? 12 + 124 * s : 12 + 90 * s;
      const halfRad = ((flexionDeg / 2) * Math.PI) / 180;
      const segLen = 0.18;

      const hip: Point2D = { x: 0.32, y: 0.72 };
      const knee: Point2D = {
        x: hip.x + segLen * Math.cos(halfRad),
        y: hip.y - segLen * Math.sin(halfRad),
      };
      const ankle: Point2D = {
        x: knee.x + segLen * Math.cos(halfRad),
        y: hip.y,
      };

      setLandmark(landmarks, POSE_LANDMARK_INDEX.NOSE, { x: 0.09, y: 0.66 }, 0.95);
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.RIGHT_SHOULDER,
        { x: 0.16, y: 0.7 },
        0.96
      );
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.LEFT_SHOULDER,
        { x: 0.16, y: 0.71 },
        0.62
      );
      setLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_HIP, hip, 0.99);
      setLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_KNEE, knee, 0.99);
      setLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_ANKLE, ankle, 0.98);
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.RIGHT_HEEL,
        { x: ankle.x - 0.015, y: ankle.y + 0.02 },
        0.95
      );
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX,
        { x: ankle.x + 0.04, y: ankle.y - 0.05 },
        0.95
      );

      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.LEFT_HIP,
        { x: 0.32, y: 0.73 },
        0.6
      );
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.LEFT_KNEE,
        { x: 0.5, y: 0.73 },
        0.6
      );
      setLandmark(
        landmarks,
        POSE_LANDMARK_INDEX.LEFT_ANKLE,
        { x: 0.68, y: 0.73 },
        0.58
      );
      return landmarks;
    }
  }
}
