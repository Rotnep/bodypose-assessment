/**
 * Pure clinical biomechanics screening engine for 2D standing pose landmarks.
 *
 * Coordinate convention (MediaPipe normalized 2D image coordinates):
 * - x in [0, 1] left -> right on screen
 * - y in [0, 1] top -> bottom on screen
 * - In unmirrored anterior view (patient facing camera):
 *   - Patient RIGHT leg (indices 24, 26, 28, 30, 32) appears on viewer LEFT.
 *   - Patient LEFT leg  (indices 23, 25, 27, 29, 31) appears on viewer RIGHT.
 *
 * Clinical disclaimer:
 * All outputs are 2D camera-based screening estimates only and do NOT replace
 * standing long-leg radiography, handheld goniometry, or licensed PT diagnosis.
 */

export const POSE_LANDMARK_INDEX = {
  NOSE: 0,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
  LEFT_HEEL: 29,
  RIGHT_HEEL: 30,
  LEFT_FOOT_INDEX: 31,
  RIGHT_FOOT_INDEX: 32,
} as const;

export interface Point2D {
  x: number;
  y: number;
}

export interface NormalizedLandmark extends Point2D {
  z?: number;
  visibility?: number;
}

export type LegSide = "left" | "right";
export type PatientSex = "female" | "male";
export type ViewPlane = "anterior" | "sagittal";
export type CoronalClassification = "neutral" | "varus" | "valgus";
export type SagittalClassification = "normal" | "flexion_contracture" | "recurvatum";
export type DeformitySeverity = "mild" | "moderate" | "severe";
export type QAngleClassification = "normal" | "elevated" | "decreased";
export type QAngleSource = "estimated_pose" | "calibrated_landmarks";
export type PTDeformityType =
  | "none"
  | "varus"
  | "valgus"
  | "flexion_contracture"
  | "recurvatum";

export interface BonyLandmarkSet {
  asis: Point2D;
  patella: Point2D;
  tibialTuberosity: Point2D;
}

export interface ManualCalibrationPins {
  left?: Partial<BonyLandmarkSet> | null;
  right?: Partial<BonyLandmarkSet> | null;
}

export interface AlignmentAnalysisInput {
  landmarks: readonly NormalizedLandmark[];
  calibration?: ManualCalibrationPins;
  patientSex: PatientSex;
  viewPlane: ViewPlane;
  /** Image/canvas width divided by height to avoid aspect-ratio angle distortion. Defaults to 1. */
  aspectRatio?: number;
  /** Optional explicit side for sagittal screening ("auto" selects higher-visibility leg). */
  sagittalSide?: LegSide | "auto";
}

export interface QAngleMetrics {
  /** Acute Q-angle in degrees between (ASIS -> Patella) and (Patella -> Tibial Tuberosity). */
  angleDeg: number;
  /** Signed Q-angle in degrees (positive = classic lateral TT pull, negative = medialized TT). */
  signedAngleDeg: number;
  source: QAngleSource;
  classification: QAngleClassification;
  referenceRange: { min: number; max: number };
  points: BonyLandmarkSet;
  /** Signed deviation from nearest boundary of the sex-specific normal range (0 when normal). */
  deviationFromBandDeg: number;
}

export interface CoronalLegMetrics {
  side: LegSide;
  /** Interior angle Hip -> Knee -> Ankle in degrees (180 = straight). */
  hkaProxyAngleDeg: number;
  /** Signed deviation from 180°: positive (+) = Genu Varus (O-leg), negative (-) = Genu Valgus (X-leg). */
  coronalDeviationDeg: number;
  /** Normalized lateral/medial knee offset relative to Hip -> Ankle line (+ lateral / varus, - medial / valgus). */
  mechanicalAxisOffset: number;
  classification: CoronalClassification;
  severity: DeformitySeverity | null;
  hip: Point2D;
  knee: Point2D;
  ankle: Point2D;
  /** Point on the straight Hip -> Ankle line at the knee's y-coordinate (for overlay drawing). */
  axisPointAtKnee: Point2D;
  visibility: number;
}

export interface AnteriorLegMetrics {
  side: LegSide;
  coronal: CoronalLegMetrics;
  qAngle: QAngleMetrics;
}

export interface PelvicTiltMetrics {
  /** Absolute hip-line tilt angle from horizontal in degrees. */
  tiltDeg: number;
  /** Which hip sits physically higher on screen (smaller y). */
  higherSide: LegSide | "level";
  /** True when pelvic obliquity reaches screening cue threshold (>= 2.0°). */
  asymmetryFlag: boolean;
  /** Vertical difference in normalized height coordinates. */
  verticalDiffNormalized: number;
  /** Secondary reference cue: knee joint line tilt in degrees. */
  kneeLevelTiltDeg: number;
  /** Secondary reference cue: ankle malleoli line tilt in degrees. */
  ankleLevelTiltDeg: number;
  leftHip: Point2D;
  rightHip: Point2D;
}

export interface SagittalLegMetrics {
  side: LegSide;
  /** Interior angle Hip -> Knee -> Ankle in degrees (180 = full extension). */
  interiorAngleDeg: number;
  /**
   * Signed standing knee extension angle in degrees:
   * - 0° = neutral full extension
   * - positive (+) = knee flexion (anterior knee bend)
   * - negative (-) = knee hyperextension / recurvatum (posterior bowing)
   */
  extensionAngleDeg: number;
  classification: SagittalClassification;
  severity: DeformitySeverity | null;
  /** True when between -5° and -2° (outside -2°..+5° optimal range, below >5° recurvatum threshold). */
  borderlineHyperextension: boolean;
  /** Horizontal direction patient faces on screen (+1 = right, -1 = left). */
  facingDirection: 1 | -1;
  hip: Point2D;
  knee: Point2D;
  ankle: Point2D;
  heel: Point2D;
  footIndex: Point2D;
  axisPointAtKnee: Point2D;
  visibility: number;
}

export interface AlignmentAnalysisResult {
  viewPlane: ViewPlane;
  patientSex: PatientSex;
  aspectRatio: number;
  anterior: {
    left: AnteriorLegMetrics;
    right: AnteriorLegMetrics;
    pelvicTilt: PelvicTiltMetrics;
  };
  sagittal: {
    primarySide: LegSide;
    left: SagittalLegMetrics;
    right: SagittalLegMetrics;
  };
  primaryDeformity: PTDeformityType;
  primarySeverity: DeformitySeverity | null;
  primarySide: LegSide | "bilateral" | null;
}

export interface PTBaselineLegPayload {
  side: LegSide;
  coronal_classification: CoronalClassification;
  coronal_deviation_deg: number;
  hka_proxy_angle_deg: number;
  coronal_severity: DeformitySeverity | null;
  q_angle_deg: number;
  q_angle_source: QAngleSource;
  q_angle_classification: QAngleClassification;
  q_angle_reference_range: { min: number; max: number };
  sagittal_classification: SagittalClassification;
  sagittal_extension_deg: number;
  sagittal_severity: DeformitySeverity | null;
  sagittal_borderline_hyperextension: boolean;
  visibility: number;
}

export interface PTBaselineDeformityPayload {
  pt_deformity: PTDeformityType;
  pt_deformity_severity: DeformitySeverity | null;
  pt_deformity_note: string;
  pt_lld_cue: {
    pelvic_tilt_deg: number;
    higher_side: LegSide | "level";
    asymmetry_flag: boolean;
  } | null;
  assessment_meta: {
    source: "pose_screening_demo";
    schema_version: "1.0.0";
    assessed_at: string;
    view_plane: ViewPlane;
    patient_sex: PatientSex;
    aspect_ratio: number;
    calibration_used: { left: boolean; right: boolean };
    clinical_disclaimer: string;
  };
  left: PTBaselineLegPayload;
  right: PTBaselineLegPayload;
}

export const Q_ANGLE_REFERENCE_RANGES: Record<
  PatientSex,
  { min: number; max: number }
> = {
  male: { min: 10, max: 14 },
  female: { min: 15, max: 17 },
};

export const CORONAL_THRESHOLDS = {
  neutralMax: 3,
  mildMax: 7,
  moderateMax: 12,
} as const;

export const PELVIC_TILT_THRESHOLDS = {
  levelMax: 1,
  asymmetryFlagMin: 2,
} as const;

export const SAGITTAL_THRESHOLDS = {
  normalHyperextensionMax: 2,
  normalFlexionMax: 5,
  flexionMildMax: 10,
  flexionModerateMax: 20,
  recurvatumMin: 5,
  recurvatumMildMax: 10,
  recurvatumModerateMax: 15,
} as const;

const CLINICAL_DISCLAIMER_EN =
  "2D camera pose screening estimate only; not a radiographic, goniometric, or diagnostic determination. Confirm clinically with a licensed physical therapist.";

const CLINICAL_DISCLAIMER_TH =
  "เป็นการคัดกรองเบื้องต้นจากภาพ 2 มิติเท่านั้น ไม่สามารถทดแทนการวัดด้วยโกนิโอมิเตอร์ ภาพเอกซเรย์ หรือการวินิจฉัยจากนักกายภาพบำบัดได้";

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

function scalePoint(p: Point2D, aspectRatio: number): Point2D {
  return { x: p.x * aspectRatio, y: p.y };
}

function vecSub(a: Point2D, b: Point2D): Point2D {
  return { x: a.x - b.x, y: a.y - b.y };
}

function vecLen(v: Point2D): number {
  return Math.hypot(v.x, v.y);
}

/**
 * Returns interior angle in degrees [0, 180] between vectors u and v.
 */
export function angleBetweenVectorsDeg(u: Point2D, v: Point2D): number {
  const magU = vecLen(u);
  const magV = vecLen(v);
  if (magU < 1e-8 || magV < 1e-8) {
    return 0;
  }
  const dot = u.x * v.x + u.y * v.y;
  const cosTheta = clamp(dot / (magU * magV), -1, 1);
  return Math.acos(cosTheta) * (180 / Math.PI);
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
  const sum = lms.reduce((acc, lm) => acc + (lm.visibility ?? 1), 0);
  return round4(clamp(sum / lms.length, 0, 1));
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

export function classifyCoronalDeviation(coronalDeviationDeg: number): {
  classification: CoronalClassification;
  severity: DeformitySeverity | null;
} {
  const absDev = Math.abs(coronalDeviationDeg);
  if (absDev <= CORONAL_THRESHOLDS.neutralMax) {
    return { classification: "neutral", severity: null };
  }
  const classification: CoronalClassification =
    coronalDeviationDeg > 0 ? "varus" : "valgus";
  if (absDev <= CORONAL_THRESHOLDS.mildMax) {
    return { classification, severity: "mild" };
  }
  if (absDev <= CORONAL_THRESHOLDS.moderateMax) {
    return { classification, severity: "moderate" };
  }
  return { classification, severity: "severe" };
}

export function classifyQAngle(
  angleDeg: number,
  patientSex: PatientSex
): {
  classification: QAngleClassification;
  referenceRange: { min: number; max: number };
  deviationFromBandDeg: number;
} {
  const referenceRange = Q_ANGLE_REFERENCE_RANGES[patientSex];
  if (angleDeg < referenceRange.min) {
    return {
      classification: "decreased",
      referenceRange,
      deviationFromBandDeg: round1(angleDeg - referenceRange.min),
    };
  }
  if (angleDeg > referenceRange.max) {
    return {
      classification: "elevated",
      referenceRange,
      deviationFromBandDeg: round1(angleDeg - referenceRange.max),
    };
  }
  return {
    classification: "normal",
    referenceRange,
    deviationFromBandDeg: 0,
  };
}

export function classifySagittalExtension(extensionAngleDeg: number): {
  classification: SagittalClassification;
  severity: DeformitySeverity | null;
  borderlineHyperextension: boolean;
} {
  if (extensionAngleDeg > SAGITTAL_THRESHOLDS.normalFlexionMax) {
    let severity: DeformitySeverity;
    if (extensionAngleDeg <= SAGITTAL_THRESHOLDS.flexionMildMax) {
      severity = "mild";
    } else if (extensionAngleDeg <= SAGITTAL_THRESHOLDS.flexionModerateMax) {
      severity = "moderate";
    } else {
      severity = "severe";
    }
    return {
      classification: "flexion_contracture",
      severity,
      borderlineHyperextension: false,
    };
  }

  if (extensionAngleDeg < -SAGITTAL_THRESHOLDS.recurvatumMin) {
    const absHyper = Math.abs(extensionAngleDeg);
    let severity: DeformitySeverity;
    if (absHyper <= SAGITTAL_THRESHOLDS.recurvatumMildMax) {
      severity = "mild";
    } else if (absHyper <= SAGITTAL_THRESHOLDS.recurvatumModerateMax) {
      severity = "moderate";
    } else {
      severity = "severe";
    }
    return {
      classification: "recurvatum",
      severity,
      borderlineHyperextension: false,
    };
  }

  const borderlineHyperextension =
    extensionAngleDeg < -SAGITTAL_THRESHOLDS.normalHyperextensionMax;

  return {
    classification: "normal",
    severity: null,
    borderlineHyperextension,
  };
}

/**
 * Auto-estimates bony ASIS, Patella, and Tibial Tuberosity proxy coordinates
 * from MediaPipe hip, knee, and ankle landmarks.
 *
 * MediaPipe tracks hip joint center rather than bony ASIS, and joint midpoint
 * rather than tibial tuberosity, so these proxies are always tagged
 * `source: "estimated_pose"` until replaced by manual clinician calibration pins.
 */
export function estimateBonyLandmarks(
  landmarks: readonly NormalizedLandmark[],
  side: LegSide,
  aspectRatio = 1
): BonyLandmarkSet {
  const safeAspect = aspectRatio > 0 && Number.isFinite(aspectRatio) ? aspectRatio : 1;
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

  const hip = safeLandmark(landmarks, hipIdx);
  const otherHip = safeLandmark(landmarks, otherHipIdx);
  const knee = safeLandmark(landmarks, kneeIdx);
  const ankle = safeLandmark(landmarks, ankleIdx);

  const hipS = scalePoint(hip, safeAspect);
  const otherHipS = scalePoint(otherHip, safeAspect);
  const kneeS = scalePoint(knee, safeAspect);
  const ankleS = scalePoint(ankle, safeAspect);

  const hipWidth = Math.max(0.08, vecLen(vecSub(hipS, otherHipS)));
  const tibiaVec = vecSub(ankleS, kneeS);
  const tibiaLen = Math.max(0.1, vecLen(tibiaVec));
  const tibiaUnit = { x: tibiaVec.x / tibiaLen, y: tibiaVec.y / tibiaLen };
  const lateralDir = getLateralDirection(hipS, otherHipS, side);

  // ASIS lies slightly superior and lateral relative to the femoral head center.
  const asisS: Point2D = {
    x: hipS.x + lateralDir * 0.16 * hipWidth,
    y: hipS.y - 0.15 * hipWidth,
  };

  // Patella center proxy coincides with the anterior knee joint center.
  const patellaS: Point2D = { x: kneeS.x, y: kneeS.y };

  // Tibial tuberosity sits ~22% distal along the tibia with slight lateral physiological offset.
  const ttS: Point2D = {
    x: kneeS.x + tibiaUnit.x * (0.22 * tibiaLen) + lateralDir * (0.018 * tibiaLen),
    y: kneeS.y + tibiaUnit.y * (0.22 * tibiaLen),
  };

  return {
    asis: { x: round4(asisS.x / safeAspect), y: round4(asisS.y) },
    patella: { x: round4(patellaS.x / safeAspect), y: round4(patellaS.y) },
    tibialTuberosity: { x: round4(ttS.x / safeAspect), y: round4(ttS.y) },
  };
}

/**
 * Computes exact geometric Q-angle between the ASIS -> Patella line and
 * the Patella -> Tibial Tuberosity vector.
 */
export function computeQAngleFromPoints(
  points: BonyLandmarkSet,
  side: LegSide,
  lateralDir: 1 | -1,
  patientSex: PatientSex,
  source: QAngleSource,
  aspectRatio = 1
): QAngleMetrics {
  const safeAspect = aspectRatio > 0 && Number.isFinite(aspectRatio) ? aspectRatio : 1;
  const asisS = scalePoint(points.asis, safeAspect);
  const patellaS = scalePoint(points.patella, safeAspect);
  const ttS = scalePoint(points.tibialTuberosity, safeAspect);

  const proximalDown = vecSub(patellaS, asisS);
  const distalDown = vecSub(ttS, patellaS);
  const unsignedDeg = angleBetweenVectorsDeg(proximalDown, distalDown);

  // 2D cross product z-component determines whether distal vector pulls laterally (+) or medially (-).
  const crossZ = proximalDown.x * distalDown.y - proximalDown.y * distalDown.x;
  // When proximal vector goes down-medially and distal goes down-laterally:
  // - Right leg (viewer-left, lateralDir = -1): crossZ > 0 means lateral TT pull.
  // - Left leg (viewer-right, lateralDir = +1): crossZ < 0 means lateral TT pull.
  const anatomicalLateralSign = -lateralDir;
  const signedRaw =
    Math.abs(crossZ) < 1e-10
      ? 0
      : Math.sign(crossZ * anatomicalLateralSign) * unsignedDeg;

  const angleDeg = round1(unsignedDeg);
  const signedAngleDeg = round1(signedRaw);
  const { classification, referenceRange, deviationFromBandDeg } = classifyQAngle(
    angleDeg,
    patientSex
  );

  // Preserve unused `side` awareness via strict validation safety.
  void side;

  return {
    angleDeg,
    signedAngleDeg,
    source,
    classification,
    referenceRange,
    points: {
      asis: { x: points.asis.x, y: points.asis.y },
      patella: { x: points.patella.x, y: points.patella.y },
      tibialTuberosity: {
        x: points.tibialTuberosity.x,
        y: points.tibialTuberosity.y,
      },
    },
    deviationFromBandDeg,
  };
}

function computeCoronalLegMetrics(
  landmarks: readonly NormalizedLandmark[],
  side: LegSide,
  aspectRatio: number
): CoronalLegMetrics {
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

  const hip = safeLandmark(landmarks, hipIdx);
  const otherHip = safeLandmark(landmarks, otherHipIdx);
  const knee = safeLandmark(landmarks, kneeIdx);
  const ankle = safeLandmark(landmarks, ankleIdx);

  const hipS = scalePoint(hip, aspectRatio);
  const otherHipS = scalePoint(otherHip, aspectRatio);
  const kneeS = scalePoint(knee, aspectRatio);
  const ankleS = scalePoint(ankle, aspectRatio);

  const vUp = vecSub(hipS, kneeS);
  const vDown = vecSub(ankleS, kneeS);
  const interior = angleBetweenVectorsDeg(vUp, vDown);
  const magDeviation = Math.max(0, 180 - interior);

  const axisAtKneeS = getLinePointAtY(hipS, ankleS, kneeS.y);
  const dx = kneeS.x - axisAtKneeS.x;
  const lateralDir = getLateralDirection(hipS, otherHipS, side);
  const mechanicalAxisOffset = dx * lateralDir;
  const signedDeviation =
    Math.abs(mechanicalAxisOffset) < 1e-6
      ? 0
      : Math.sign(mechanicalAxisOffset) * magDeviation;

  const roundedDeviation = round1(signedDeviation);
  const { classification, severity } = classifyCoronalDeviation(roundedDeviation);

  return {
    side,
    hkaProxyAngleDeg: round1(interior),
    coronalDeviationDeg: roundedDeviation,
    mechanicalAxisOffset: round4(mechanicalAxisOffset),
    classification,
    severity,
    hip: { x: hip.x, y: hip.y },
    knee: { x: knee.x, y: knee.y },
    ankle: { x: ankle.x, y: ankle.y },
    axisPointAtKnee: {
      x: round4(axisAtKneeS.x / aspectRatio),
      y: round4(axisAtKneeS.y),
    },
    visibility: meanVisibility([hip, knee, ankle]),
  };
}

function lineTiltDeg(a: Point2D, b: Point2D, aspectRatio: number): number {
  const dx = Math.abs((b.x - a.x) * aspectRatio);
  const dy = Math.abs(b.y - a.y);
  if (dx < 1e-8 && dy < 1e-8) return 0;
  return round1(Math.atan2(dy, dx) * (180 / Math.PI));
}

function computePelvicTilt(
  landmarks: readonly NormalizedLandmark[],
  aspectRatio: number
): PelvicTiltMetrics {
  const leftHip = safeLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_HIP);
  const rightHip = safeLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_HIP);
  const leftKnee = safeLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_KNEE);
  const rightKnee = safeLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_KNEE);
  const leftAnkle = safeLandmark(landmarks, POSE_LANDMARK_INDEX.LEFT_ANKLE);
  const rightAnkle = safeLandmark(landmarks, POSE_LANDMARK_INDEX.RIGHT_ANKLE);

  const tiltDeg = lineTiltDeg(leftHip, rightHip, aspectRatio);
  const verticalDiffNormalized = round4(Math.abs(leftHip.y - rightHip.y));

  let higherSide: LegSide | "level" = "level";
  if (tiltDeg >= PELVIC_TILT_THRESHOLDS.levelMax) {
    // Smaller screen y is physically higher.
    higherSide = leftHip.y < rightHip.y ? "left" : "right";
  }

  return {
    tiltDeg,
    higherSide,
    asymmetryFlag: tiltDeg >= PELVIC_TILT_THRESHOLDS.asymmetryFlagMin,
    verticalDiffNormalized,
    kneeLevelTiltDeg: lineTiltDeg(leftKnee, rightKnee, aspectRatio),
    ankleLevelTiltDeg: lineTiltDeg(leftAnkle, rightAnkle, aspectRatio),
    leftHip: { x: leftHip.x, y: leftHip.y },
    rightHip: { x: rightHip.x, y: rightHip.y },
  };
}

function computeSagittalLegMetrics(
  landmarks: readonly NormalizedLandmark[],
  side: LegSide,
  aspectRatio: number
): SagittalLegMetrics {
  const hipIdx =
    side === "left" ? POSE_LANDMARK_INDEX.LEFT_HIP : POSE_LANDMARK_INDEX.RIGHT_HIP;
  const kneeIdx =
    side === "left" ? POSE_LANDMARK_INDEX.LEFT_KNEE : POSE_LANDMARK_INDEX.RIGHT_KNEE;
  const ankleIdx =
    side === "left"
      ? POSE_LANDMARK_INDEX.LEFT_ANKLE
      : POSE_LANDMARK_INDEX.RIGHT_ANKLE;
  const heelIdx =
    side === "left" ? POSE_LANDMARK_INDEX.LEFT_HEEL : POSE_LANDMARK_INDEX.RIGHT_HEEL;
  const footIdx =
    side === "left"
      ? POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX
      : POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX;

  const hip = safeLandmark(landmarks, hipIdx);
  const knee = safeLandmark(landmarks, kneeIdx);
  const ankle = safeLandmark(landmarks, ankleIdx);
  const heel = safeLandmark(landmarks, heelIdx);
  const footIndex = safeLandmark(landmarks, footIdx);

  const hipS = scalePoint(hip, aspectRatio);
  const kneeS = scalePoint(knee, aspectRatio);
  const ankleS = scalePoint(ankle, aspectRatio);

  const vUp = vecSub(hipS, kneeS);
  const vDown = vecSub(ankleS, kneeS);
  const interior = angleBetweenVectorsDeg(vUp, vDown);
  const magDeviation = Math.max(0, 180 - interior);

  // Facing direction from heel -> toe (+1 right, -1 left).
  const footDeltaX = footIndex.x - heel.x;
  const ankleDeltaX = footIndex.x - ankle.x;
  const facingDirection: 1 | -1 =
    Math.abs(footDeltaX) > 1e-4
      ? footDeltaX >= 0
        ? 1
        : -1
      : ankleDeltaX >= 0
        ? 1
        : -1;

  const axisAtKneeS = getLinePointAtY(hipS, ankleS, kneeS.y);
  const dx = kneeS.x - axisAtKneeS.x;
  // Knee moving anteriorly (toward facingDirection) = Flexion (+).
  // Knee bowing posteriorly (opposite facingDirection) = Hyperextension / Recurvatum (-).
  const anteriorOffset = dx * facingDirection;
  const signedExtension =
    Math.abs(anteriorOffset) < 1e-6
      ? 0
      : Math.sign(anteriorOffset) * magDeviation;

  const roundedExtension = round1(signedExtension);
  const { classification, severity, borderlineHyperextension } =
    classifySagittalExtension(roundedExtension);

  return {
    side,
    interiorAngleDeg: round1(interior),
    extensionAngleDeg: roundedExtension,
    classification,
    severity,
    borderlineHyperextension,
    facingDirection,
    hip: { x: hip.x, y: hip.y },
    knee: { x: knee.x, y: knee.y },
    ankle: { x: ankle.x, y: ankle.y },
    heel: { x: heel.x, y: heel.y },
    footIndex: { x: footIndex.x, y: footIndex.y },
    axisPointAtKnee: {
      x: round4(axisAtKneeS.x / aspectRatio),
      y: round4(axisAtKneeS.y),
    },
    visibility: meanVisibility([hip, knee, ankle, heel, footIndex]),
  };
}

function buildAnteriorLeg(
  landmarks: readonly NormalizedLandmark[],
  side: LegSide,
  patientSex: PatientSex,
  aspectRatio: number,
  calibration?: ManualCalibrationPins
): AnteriorLegMetrics {
  const coronal = computeCoronalLegMetrics(landmarks, side, aspectRatio);
  const estimatedPoints = estimateBonyLandmarks(landmarks, side, aspectRatio);
  const manual = calibration?.[side];
  const hasManualOverride = Boolean(
    manual && (manual.asis || manual.patella || manual.tibialTuberosity)
  );
  const resolvedPoints: BonyLandmarkSet = hasManualOverride
    ? {
        asis: manual?.asis ?? estimatedPoints.asis,
        patella: manual?.patella ?? estimatedPoints.patella,
        tibialTuberosity:
          manual?.tibialTuberosity ?? estimatedPoints.tibialTuberosity,
      }
    : estimatedPoints;

  const hipIdx =
    side === "left" ? POSE_LANDMARK_INDEX.LEFT_HIP : POSE_LANDMARK_INDEX.RIGHT_HIP;
  const otherHipIdx =
    side === "left" ? POSE_LANDMARK_INDEX.RIGHT_HIP : POSE_LANDMARK_INDEX.LEFT_HIP;
  const hipS = scalePoint(safeLandmark(landmarks, hipIdx), aspectRatio);
  const otherHipS = scalePoint(safeLandmark(landmarks, otherHipIdx), aspectRatio);
  const lateralDir = getLateralDirection(hipS, otherHipS, side);

  const qAngle = computeQAngleFromPoints(
    resolvedPoints,
    side,
    lateralDir,
    patientSex,
    hasManualOverride ? "calibrated_landmarks" : "estimated_pose",
    aspectRatio
  );

  return { side, coronal, qAngle };
}

function resolvePrimaryDeformity(
  viewPlane: ViewPlane,
  anteriorLeft: AnteriorLegMetrics,
  anteriorRight: AnteriorLegMetrics,
  sagittalPrimary: SagittalLegMetrics
): {
  primaryDeformity: PTDeformityType;
  primarySeverity: DeformitySeverity | null;
  primarySide: LegSide | "bilateral" | null;
} {
  if (viewPlane === "sagittal") {
    if (sagittalPrimary.classification === "normal") {
      return { primaryDeformity: "none", primarySeverity: null, primarySide: null };
    }
    return {
      primaryDeformity: sagittalPrimary.classification,
      primarySeverity: sagittalPrimary.severity,
      primarySide: sagittalPrimary.side,
    };
  }

  const leftNonNeutral = anteriorLeft.coronal.classification !== "neutral";
  const rightNonNeutral = anteriorRight.coronal.classification !== "neutral";

  if (!leftNonNeutral && !rightNonNeutral) {
    return { primaryDeformity: "none", primarySeverity: null, primarySide: null };
  }

  const leftAbs = Math.abs(anteriorLeft.coronal.coronalDeviationDeg);
  const rightAbs = Math.abs(anteriorRight.coronal.coronalDeviationDeg);
  const worst = rightAbs >= leftAbs ? anteriorRight.coronal : anteriorLeft.coronal;

  const primarySide: LegSide | "bilateral" =
    leftNonNeutral && rightNonNeutral ? "bilateral" : worst.side;

  return {
    primaryDeformity: worst.classification as PTDeformityType,
    primarySeverity: worst.severity,
    primarySide,
  };
}

/**
 * Main pure screening analysis entrypoint for 2D MediaPipe pose landmarks.
 */
export function analyzeLowerLimbAlignment(
  input: AlignmentAnalysisInput
): AlignmentAnalysisResult {
  const aspectRatio =
    input.aspectRatio && input.aspectRatio > 0 && Number.isFinite(input.aspectRatio)
      ? input.aspectRatio
      : 1;

  const anteriorRight = buildAnteriorLeg(
    input.landmarks,
    "right",
    input.patientSex,
    aspectRatio,
    input.calibration
  );
  const anteriorLeft = buildAnteriorLeg(
    input.landmarks,
    "left",
    input.patientSex,
    aspectRatio,
    input.calibration
  );
  const pelvicTilt = computePelvicTilt(input.landmarks, aspectRatio);

  const sagittalRight = computeSagittalLegMetrics(input.landmarks, "right", aspectRatio);
  const sagittalLeft = computeSagittalLegMetrics(input.landmarks, "left", aspectRatio);

  const requestedSide = input.sagittalSide ?? "auto";
  const primarySagittalSide: LegSide =
    requestedSide === "auto"
      ? sagittalRight.visibility >= sagittalLeft.visibility
        ? "right"
        : "left"
      : requestedSide;

  const primarySagittal =
    primarySagittalSide === "right" ? sagittalRight : sagittalLeft;

  const { primaryDeformity, primarySeverity, primarySide } =
    resolvePrimaryDeformity(
      input.viewPlane,
      anteriorLeft,
      anteriorRight,
      primarySagittal
    );

  return {
    viewPlane: input.viewPlane,
    patientSex: input.patientSex,
    aspectRatio,
    anterior: {
      left: anteriorLeft,
      right: anteriorRight,
      pelvicTilt,
    },
    sagittal: {
      primarySide: primarySagittalSide,
      left: sagittalLeft,
      right: sagittalRight,
    },
    primaryDeformity,
    primarySeverity,
    primarySide,
  };
}

function buildLegPayload(
  anterior: AnteriorLegMetrics,
  sagittal: SagittalLegMetrics
): PTBaselineLegPayload {
  return {
    side: anterior.side,
    coronal_classification: anterior.coronal.classification,
    coronal_deviation_deg: anterior.coronal.coronalDeviationDeg,
    hka_proxy_angle_deg: anterior.coronal.hkaProxyAngleDeg,
    coronal_severity: anterior.coronal.severity,
    q_angle_deg: anterior.qAngle.angleDeg,
    q_angle_source: anterior.qAngle.source,
    q_angle_classification: anterior.qAngle.classification,
    q_angle_reference_range: { ...anterior.qAngle.referenceRange },
    sagittal_classification: sagittal.classification,
    sagittal_extension_deg: sagittal.extensionAngleDeg,
    sagittal_severity: sagittal.severity,
    sagittal_borderline_hyperextension: sagittal.borderlineHyperextension,
    visibility: anterior.coronal.visibility,
  };
}

function formatSignedDeg(value: number): string {
  return value > 0 ? `+${value.toFixed(1)}°` : `${value.toFixed(1)}°`;
}

function buildDeformityNote(
  result: AlignmentAnalysisResult,
  lang: "en" | "th"
): string {
  const { right, left, pelvicTilt } = result.anterior;
  const anyCalibrated =
    left.qAngle.source === "calibrated_landmarks" ||
    right.qAngle.source === "calibrated_landmarks";

  if (lang === "th") {
    const srcLabel = anyCalibrated ? "ปรับหมุดกระดูกแล้ว" : "ประมาณจากจุดข้อท่าทาง";
    if (result.viewPlane === "sagittal") {
      const leg = result.sagittal[result.sagittal.primarySide];
      const sideLabel = leg.side === "right" ? "ขวา" : "ซ้าย";
      const clsLabel =
        leg.classification === "flexion_contracture"
          ? "ข้อเข่างอติด"
          : leg.classification === "recurvatum"
            ? "เข่าแอ่นหลัง"
            : "แนวเหยียดเข่าปกติ";
      const sevLabelTh =
        leg.severity === "mild"
          ? "เล็กน้อย"
          : leg.severity === "moderate"
            ? "ปานกลาง"
            : leg.severity === "severe"
              ? "รุนแรง"
              : "";
      const sevLabel = sevLabelTh ? ` (ระดับ${sevLabelTh})` : "";
      return `คัดกรองภาพถ่าย 2 มิติ ด้านข้าง (${srcLabel}): ขา${sideLabel} ${clsLabel}${sevLabel} มุมเหยียด ${formatSignedDeg(leg.extensionAngleDeg)}. ${CLINICAL_DISCLAIMER_TH}`;
    }

    const rCls =
      right.coronal.classification === "varus"
        ? "เข่าโก่ง"
        : right.coronal.classification === "valgus"
          ? "เข่ากาง"
          : "แนวปกติ";
    const lCls =
      left.coronal.classification === "varus"
        ? "เข่าโก่ง"
        : left.coronal.classification === "valgus"
          ? "เข่ากาง"
          : "แนวปกติ";
    const tiltCue = pelvicTilt.asymmetryFlag
      ? `เอียงเชิงกราน ${pelvicTilt.tiltDeg.toFixed(1)}° (พบความไม่สมมาตร ควรคัดกรองความยาวขา)`
      : `ระดับเชิงกราน ${pelvicTilt.tiltDeg.toFixed(1)}° (สมดุล)`;
    return `คัดกรองภาพถ่าย 2 มิติ ด้านหน้า (${srcLabel}): ขวา ${rCls} ${formatSignedDeg(right.coronal.coronalDeviationDeg)} Q-angle ${right.qAngle.angleDeg.toFixed(1)}°, ซ้าย ${lCls} ${formatSignedDeg(left.coronal.coronalDeviationDeg)} Q-angle ${left.qAngle.angleDeg.toFixed(1)}°, ${tiltCue}. ${CLINICAL_DISCLAIMER_TH}`;
  }

  const srcLabel = anyCalibrated ? "calibrated bony landmarks" : "estimated pose";
  if (result.viewPlane === "sagittal") {
    const leg = result.sagittal[result.sagittal.primarySide];
    const sideLabel = leg.side === "right" ? "Right" : "Left";
    const clsLabel =
      leg.classification === "flexion_contracture"
        ? "flexion contracture"
        : leg.classification === "recurvatum"
          ? "genu recurvatum"
          : "normal standing extension";
    const sevLabel = leg.severity ? ` (${leg.severity})` : "";
    const borderline = leg.borderlineHyperextension
      ? " [borderline 2-5 deg hyperextension]"
      : "";
    return `2D sagittal pose screening (${srcLabel}): ${sideLabel} leg ${clsLabel}${sevLabel}, extension ${formatSignedDeg(leg.extensionAngleDeg)}${borderline}. Confirm with goniometer/radiograph.`;
  }

  const formatSide = (m: AnteriorLegMetrics, code: "R" | "L") => {
    const sev = m.coronal.severity ? ` ${m.coronal.severity}` : "";
    return `${code} ${m.coronal.classification}${sev} ${formatSignedDeg(m.coronal.coronalDeviationDeg)} (Q ${m.qAngle.angleDeg.toFixed(1)}° ${m.qAngle.classification})`;
  };
  const tiltSummary = pelvicTilt.asymmetryFlag
    ? `pelvic tilt ${pelvicTilt.tiltDeg.toFixed(1)}° (higher ${pelvicTilt.higherSide}, asymmetry cue)`
    : `pelvic tilt ${pelvicTilt.tiltDeg.toFixed(1)}° (level)`;

  return `2D anterior pose screening (${srcLabel}): ${formatSide(right, "R")}; ${formatSide(left, "L")}; ${tiltSummary}. Confirm with goniometer/radiograph.`;
}

/**
 * Exports screening results into `knee-oa-hep-monorepo`'s `PTBaselineAssessment`
 * deformity fields alongside detailed bilateral metrics JSON.
 */
export function toPTBaselineDeformityPayload(
  result: AlignmentAnalysisResult,
  options?: {
    assessedAt?: string;
    language?: "en" | "th";
  }
): PTBaselineDeformityPayload {
  const lang = options?.language ?? "en";
  const assessedAt = options?.assessedAt ?? new Date().toISOString();

  return {
    pt_deformity: result.primaryDeformity,
    pt_deformity_severity: result.primarySeverity,
    pt_deformity_note: buildDeformityNote(result, lang),
    pt_lld_cue:
      result.viewPlane === "anterior"
        ? {
            pelvic_tilt_deg: result.anterior.pelvicTilt.tiltDeg,
            higher_side: result.anterior.pelvicTilt.higherSide,
            asymmetry_flag: result.anterior.pelvicTilt.asymmetryFlag,
          }
        : null,
    assessment_meta: {
      source: "pose_screening_demo",
      schema_version: "1.0.0",
      assessed_at: assessedAt,
      view_plane: result.viewPlane,
      patient_sex: result.patientSex,
      aspect_ratio: round4(result.aspectRatio),
      calibration_used: {
        left: result.anterior.left.qAngle.source === "calibrated_landmarks",
        right: result.anterior.right.qAngle.source === "calibrated_landmarks",
      },
      clinical_disclaimer:
        lang === "th" ? CLINICAL_DISCLAIMER_TH : CLINICAL_DISCLAIMER_EN,
    },
    left: buildLegPayload(result.anterior.left, result.sagittal.left),
    right: buildLegPayload(result.anterior.right, result.sagittal.right),
  };
}
