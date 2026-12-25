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

function computeMedian(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Computes the per-landmark coordinate-wise median (x, y, z, visibility)
 * across a window of pose frames for temporal stability capture.
 */
export function computeMedianLandmarks(
  frames: readonly (readonly NormalizedLandmark[])[]
): NormalizedLandmark[] {
  if (frames.length === 0) {
    throw new Error("Cannot compute median landmarks from an empty frame list.");
  }

  const count = frames[0].length;
  if (count === 0) {
    throw new Error("Cannot compute median landmarks from frames with zero landmarks.");
  }

  for (let f = 1; f < frames.length; f++) {
    if (frames[f].length !== count) {
      throw new Error(
        `Inconsistent landmark count across frames: expected ${count}, received ${frames[f].length} at frame ${f}.`
      );
    }
  }

  const result: NormalizedLandmark[] = [];
  for (let i = 0; i < count; i++) {
    const xs: number[] = [];
    const ys: number[] = [];
    const zs: number[] = [];
    const visibilities: number[] = [];

    for (const frame of frames) {
      const lm = frame[i];
      if (!lm || !Number.isFinite(lm.x) || !Number.isFinite(lm.y)) {
        throw new Error(`Missing or invalid pose landmark at index ${i}.`);
      }
      xs.push(lm.x);
      ys.push(lm.y);
      if (lm.z !== undefined && Number.isFinite(lm.z)) {
        zs.push(lm.z);
      }
      if (lm.visibility !== undefined && Number.isFinite(lm.visibility)) {
        visibilities.push(lm.visibility);
      }
    }

    const medianLm: NormalizedLandmark = {
      x: computeMedian(xs),
      y: computeMedian(ys),
    };
    if (zs.length > 0) {
      medianLm.z = computeMedian(zs);
    }
    if (visibilities.length > 0) {
      medianLm.visibility = computeMedian(visibilities);
    }
    result.push(medianLm);
  }

  return result;
}

export interface FacePrivacyRegion {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  visible: boolean;
}

const FACE_LANDMARK_MIN_VISIBILITY = 0.2;

function isFinitePoint(lm: NormalizedLandmark | undefined): lm is NormalizedLandmark {
  return Boolean(lm && Number.isFinite(lm.x) && Number.isFinite(lm.y));
}

function getLmVisibility(lm: NormalizedLandmark): number {
  return lm.visibility !== undefined && Number.isFinite(lm.visibility)
    ? clamp(lm.visibility, 0, 1)
    : 1;
}

/**
 * Extracts a padded normalized [0, 1] privacy oval covering the head/face
 * using MediaPipe face landmarks (0..10), falling back to NOSE + shoulder width
 * when ears/eyes are missing or left at placeholder default coordinates.
 */
export function extractFacePrivacyRegion(
  landmarks: readonly NormalizedLandmark[]
): FacePrivacyRegion | null {
  if (landmarks.length === 0) {
    return null;
  }

  const noseRaw = landmarks[POSE_LANDMARK_INDEX.NOSE];
  const nose = isFinitePoint(noseRaw) ? noseRaw : null;

  const leftShoulderRaw = landmarks[POSE_LANDMARK_INDEX.LEFT_SHOULDER];
  const rightShoulderRaw = landmarks[POSE_LANDMARK_INDEX.RIGHT_SHOULDER];
  const leftShoulder = isFinitePoint(leftShoulderRaw) ? leftShoulderRaw : null;
  const rightShoulder = isFinitePoint(rightShoulderRaw) ? rightShoulderRaw : null;

  const shoulderWidth =
    leftShoulder && rightShoulder
      ? Math.hypot(leftShoulder.x - rightShoulder.x, leftShoulder.y - rightShoulder.y)
      : null;

  const maxFaceRadius =
    shoulderWidth !== null && shoulderWidth >= 0.08
      ? Math.max(0.22, shoulderWidth * 0.85)
      : 0.25;

  // Gather non-nose face landmarks (1..10), rejecting placeholder defaults at (0.5, 0.5).
  const candidateNonNose: NormalizedLandmark[] = [];
  for (let i = 1; i <= 10; i++) {
    const lm = landmarks[i];
    if (!isFinitePoint(lm)) continue;
    const isAtCenterDefault = Math.hypot(lm.x - 0.5, lm.y - 0.5) < 1e-3;
    if (nose) {
      const distToNose = Math.hypot(lm.x - nose.x, lm.y - nose.y);
      if (isAtCenterDefault && distToNose > 0.1) continue;
      if (distToNose > maxFaceRadius) continue;
    }
    candidateNonNose.push(lm);
  }

  // Verify non-nose points are not all collapsed to one identical placeholder coordinate.
  let hasSpread = false;
  if (candidateNonNose.length >= 2) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    for (const lm of candidateNonNose) {
      if (lm.x < minX) minX = lm.x;
      if (lm.x > maxX) maxX = lm.x;
      if (lm.y < minY) minY = lm.y;
      if (lm.y > maxY) maxY = lm.y;
    }
    hasSpread = Math.hypot(maxX - minX, maxY - minY) >= 0.015;
  }

  const usableFace: NormalizedLandmark[] = [];
  if (hasSpread) {
    for (const lm of candidateNonNose) {
      usableFace.push(lm);
    }
    if (nose) {
      usableFace.push(nose);
    }
  }

  if (usableFace.length >= 3) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let maxVis = 0;

    for (const lm of usableFace) {
      if (lm.x < minX) minX = lm.x;
      if (lm.x > maxX) maxX = lm.x;
      if (lm.y < minY) minY = lm.y;
      if (lm.y > maxY) maxY = lm.y;
      const v = getLmVisibility(lm);
      if (v > maxVis) maxVis = v;
    }

    const spanX = Math.max(maxX - minX, 0.03);
    const spanY = Math.max(maxY - minY, 0.035);
    const cx = clamp((minX + maxX) / 2, 0, 1);
    const cy = clamp((minY + maxY) / 2 - spanY * 0.08, 0, 1);
    const rx = clamp(Math.max(spanX * 0.72, 0.03), 0.03, 0.28);
    const ry = clamp(Math.max(spanY * 1.25, spanX * 0.85, 0.04), 0.04, 0.32);

    return {
      cx: round4(cx),
      cy: round4(cy),
      rx: round4(rx),
      ry: round4(ry),
      visible: maxVis >= FACE_LANDMARK_MIN_VISIBILITY,
    };
  }

  // Fallback to NOSE + shoulder width (or neck distance for narrow side-view shoulders).
  if (!nose) {
    return null;
  }

  let headWidthBase: number;
  let headHeightBase: number;
  let cxRaw = nose.x;

  if (shoulderWidth !== null && shoulderWidth >= 0.08) {
    headWidthBase = clamp(shoulderWidth * 0.24, 0.045, 0.18);
    headHeightBase = clamp(shoulderWidth * 0.28, 0.055, 0.22);
  } else if (leftShoulder || rightShoulder) {
    const midShoulderX =
      leftShoulder && rightShoulder
        ? (leftShoulder.x + rightShoulder.x) / 2
        : (leftShoulder ?? rightShoulder)!.x;
    const midShoulderY =
      leftShoulder && rightShoulder
        ? (leftShoulder.y + rightShoulder.y) / 2
        : (leftShoulder ?? rightShoulder)!.y;
    const neckDist = Math.abs(midShoulderY - nose.y);
    const scale = clamp(neckDist * 1.1, 0.05, 0.16);
    headWidthBase = clamp(scale * 0.9, 0.045, 0.18);
    headHeightBase = clamp(scale * 1.05, 0.055, 0.22);
    // In side profile, shift slightly from the nose back toward the skull center above the shoulder.
    cxRaw = nose.x + clamp((midShoulderX - nose.x) * 0.3, -headWidthBase * 0.4, headWidthBase * 0.4);
  } else {
    headWidthBase = 0.075;
    headHeightBase = 0.09;
  }

  const cx = clamp(cxRaw, 0, 1);
  const cy = clamp(nose.y - headHeightBase * 0.08, 0, 1);

  return {
    cx: round4(cx),
    cy: round4(cy),
    rx: round4(headWidthBase),
    ry: round4(headHeightBase),
    visible: getLmVisibility(nose) >= FACE_LANDMARK_MIN_VISIBILITY,
  };
}

export interface ClinicalImplicationItem {
  id: string;
  severity: "info" | "caution" | "high";
  title_en: string;
  title_th: string;
  detail_en: string;
  detail_th: string;
  suggested_max_tier?: 1 | 2 | 3 | 4;
}

export interface ClinicalImplicationExtras {
  aromFlexDeg?: number | null;
  fppaPeakDeg?: number | null;
  pelvicDropDeg?: number | null;
}

function deriveSingleViewImplications(
  result: AlignmentAnalysisResult,
  extras?: ClinicalImplicationExtras
): ClinicalImplicationItem[] {
  const items: ClinicalImplicationItem[] = [];

  if (result.primarySeverity === "severe") {
    items.push({
      id: "severe_deformity",
      severity: "high",
      title_en: "Severe alignment deviation detected",
      title_th: "พบแนวข้อเข่าผิดรูปในระดับรุนแรง",
      detail_en:
        "Cap initial HEP progression at Tier 2 pending licensed PT examination and emphasize proximal hip control to reduce abnormal joint loading.",
      detail_th:
        "แนะนำจำกัดระดับความยากของท่าออกกำลังกายเริ่มต้นไม่เกิน Tier 2 รอการตรวจประเมินจากนักกายภาพบำบัด และเน้นการควบคุมกล้ามเนื้อสะโพกส่วนต้นเพื่อลดแรงกดทับผิดแนวที่ข้อเข่า",
      suggested_max_tier: 2,
    });
  }

  const primarySagittal = result.sagittal[result.sagittal.primarySide];
  const isRecurvatum =
    result.primaryDeformity === "recurvatum" ||
    (result.viewPlane === "sagittal" &&
      primarySagittal.classification === "recurvatum");
  const isFlexionContracture =
    result.primaryDeformity === "flexion_contracture" ||
    (result.viewPlane === "sagittal" &&
      primarySagittal.classification === "flexion_contracture");

  if (isRecurvatum) {
    items.push({
      id: "recurvatum",
      severity: "caution",
      title_en: "Genu recurvatum precaution",
      title_th: "ข้อควรระวังภาวะเข่าแอ่นหลัง (Genu Recurvatum)",
      detail_en:
        "Avoid terminal knee locking, snapping into hyperextension, and Terminal Knee Extension (TKE) band drills. Cue soft-knee control in standing tasks.",
      detail_th:
        "หลีกเลี่ยงการล็อกเข่าสุดหรือกระแทกแอ่นหลัง รวมถึงหลีกเลี่ยงท่าดึงยางยืดเหยียดเข่าสุด (TKE) และเน้นการฝึกควบคุมเข่าไม่ให้แอ่นในท่ายืน",
    });
  }

  if (isFlexionContracture) {
    items.push({
      id: "flexion_contracture",
      severity: "caution",
      title_en: "Incomplete standing knee extension",
      title_th: "ข้อเข่าเหยียดไม่สุดในท่ายืน (Flexion Contracture)",
      detail_en:
        "Prioritize gentle progressive knee extension mobility and hamstring flexibility before advancing standing closed-chain load.",
      detail_th:
        "ให้ความสำคัญกับการยืดเหยียดข้อเข่าอย่างค่อยเป็นค่อยไปและเพิ่มความยืดหยุ่นกล้ามเนื้อต้นขาด้านหลังก่อนเพิ่มแรงกดในท่ายืนแบบลงน้ำหนัก",
    });
  }

  if (result.viewPlane === "anterior") {
    const elevatedQ =
      result.anterior.left.qAngle.classification === "elevated" ||
      result.anterior.right.qAngle.classification === "elevated";
    if (elevatedQ) {
      items.push({
        id: "elevated_q_angle",
        severity: "caution",
        title_en: "Elevated Q-angle (patellofemoral precaution)",
        title_th: "ค่า Q-angle สูง (ข้อควรระวังลูกสะบ้าและกระดูกต้นขา)",
        detail_en:
          "Apply patellofemoral tracking precautions: prioritize hip abductors (clamshell, iso hip abd) and monitor anterior knee pain during SAQ 30°-0°.",
        detail_th:
          "ระวังแนวการเคลื่อนตัวของลูกสะบ้า เน้นเสริมความแข็งแรงกล้ามเนื้อกางสะโพก (clamshell, iso hip abd) และสังเกตอาการปวดหน้าเข่าขณะทำท่า SAQ 30°-0°",
      });
    }

    if (result.anterior.pelvicTilt.asymmetryFlag) {
      items.push({
        id: "pelvic_tilt_asymmetry",
        severity: "caution",
        title_en: "Pelvic obliquity / apparent LLD cue",
        title_th: "เชิงกรานเอียง / สัญญาณความยาวขาไม่เท่ากัน",
        detail_en:
          "Confirm true vs apparent leg length discrepancy (LLD) with a clinical tape measure. Avoid unilateral high step-ups if discrepancy is >= 1.5 cm.",
        detail_th:
          "ยืนยันความยาวขาจริงเทียบกับความยาวขาเทียมด้วยสายวัดทางคลินิก และหลีกเลี่ยงท่าก้าวขึ้นสเต็ปสูงขาเดียวหากพบความต่าง >= 1.5 ซม.",
      });
    }
  }

  if (
    extras?.aromFlexDeg != null &&
    Number.isFinite(extras.aromFlexDeg) &&
    extras.aromFlexDeg < 95
  ) {
    items.push({
      id: "limited_arom_flexion",
      severity: "caution",
      title_en: "Limited active knee flexion ROM",
      title_th: "พิสัยการงอข้อเข่าด้วยตนเอง (AROM) จำกัด",
      detail_en:
        "Active flexion is below 95°. Prioritize mobility drills (heel slides, seated dangle) prior to deep closed-chain strengthening.",
      detail_th:
        "มุมงอเข่าด้วยตนเองน้อยกว่า 95° ควรเน้นท่าเพิ่มความยืดหยุ่นและการเคลื่อนไหวข้อ (heel slides, seated dangle) ก่อนฝึกกำลังแบบงอเข่าลึก",
    });
  }

  if (
    extras?.fppaPeakDeg != null &&
    Number.isFinite(extras.fppaPeakDeg) &&
    extras.fppaPeakDeg > 15
  ) {
    items.push({
      id: "elevated_dynamic_valgus",
      severity: "caution",
      title_en: "Elevated dynamic knee valgus (FPPA > 15°)",
      title_th: "พบเข่าบิดเข้าด้านในขณะเคลื่อนไหว (FPPA > 15°)",
      detail_en:
        "Dynamic medial collapse exceeds 15°. Emphasize gluteus medius control and hip external rotation cues before progressing to Tier 3-4 CKC loads.",
      detail_th:
        "มุมเข่าพับเข้าในขณะเคลื่อนไหวเกิน 15° ควรเน้นการควบคุมกล้ามเนื้อกางสะโพก (gluteus medius) ก่อนเพิ่มแรงกดแบบปิดในระดับ Tier 3-4",
    });
  }

  if (
    extras?.pelvicDropDeg != null &&
    Number.isFinite(extras.pelvicDropDeg) &&
    extras.pelvicDropDeg >= 4
  ) {
    items.push({
      id: "trendelenburg_pelvic_drop",
      severity: "caution",
      title_en: "Trendelenburg pelvic drop cue (>= 4°)",
      title_th: "สัญญาณเชิงกรานตกแบบ Trendelenburg (>= 4°)",
      detail_en:
        "Contralateral pelvic drop suggests hip abductor weakness. Incorporate staged hip abductor strengthening and balance control.",
      detail_th:
        "การตกของเชิงกรานบ่งชี้ถึงความอ่อนแรงของกล้ามเนื้อกางสะโพก แนะนำเสริมท่าฝึกกล้ามเนื้อสะโพกด้านข้างและการทรงตัวแบบเป็นลำดับขั้น",
    });
  }

  return items;
}

const NEUTRAL_IMPLICATION_ITEM: ClinicalImplicationItem = {
  id: "neutral_screening",
  severity: "info",
  title_en: "Neutral alignment screening",
  title_th: "ผลการคัดกรองแนวข้อเข่าอยู่ในเกณฑ์ปกติ",
  detail_en:
    "No major 2D alignment or functional red flags triggered. Confirm clinically with a licensed physical therapist before exercise progression.",
  detail_th:
    "ไม่พบสัญญาณความเสี่ยงสำคัญจากภาพคัดกรอง 2 มิติ ทั้งนี้ควรยืนยันด้วยการตรวจประเมินจากนักกายภาพบำบัดก่อนปรับเพิ่มโปรแกรมออกกำลังกาย",
};

/**
 * Derives bilingual clinical HEP precautions and suggested progression ceiling
 * from pose screening alignment metrics and optional ROM / functional extras.
 */
export function deriveClinicalImplications(
  result: AlignmentAnalysisResult,
  extras?: ClinicalImplicationExtras
): ClinicalImplicationItem[] {
  const items = deriveSingleViewImplications(result, extras);
  if (items.length === 0) {
    return [{ ...NEUTRAL_IMPLICATION_ITEM }];
  }
  return items;
}

export interface VisitDeltaMetrics {
  coronalRightDeltaDeg: number;
  coronalLeftDeltaDeg: number;
  qAngleRightDeltaDeg: number;
  qAngleLeftDeltaDeg: number;
  pelvicTiltDeltaDeg: number;
  sagittalExtDeltaDeg: number;
}

/**
 * Computes rounded (1 decimal) longitudinal deltas (current - baseline)
 * between two alignment screening visits.
 */
export function computeVisitDelta(
  baseline: AlignmentAnalysisResult,
  current: AlignmentAnalysisResult
): VisitDeltaMetrics {
  return {
    coronalRightDeltaDeg: round1(
      current.anterior.right.coronal.coronalDeviationDeg -
        baseline.anterior.right.coronal.coronalDeviationDeg
    ),
    coronalLeftDeltaDeg: round1(
      current.anterior.left.coronal.coronalDeviationDeg -
        baseline.anterior.left.coronal.coronalDeviationDeg
    ),
    qAngleRightDeltaDeg: round1(
      current.anterior.right.qAngle.angleDeg -
        baseline.anterior.right.qAngle.angleDeg
    ),
    qAngleLeftDeltaDeg: round1(
      current.anterior.left.qAngle.angleDeg -
        baseline.anterior.left.qAngle.angleDeg
    ),
    pelvicTiltDeltaDeg: round1(
      current.anterior.pelvicTilt.tiltDeg -
        baseline.anterior.pelvicTilt.tiltDeg
    ),
    sagittalExtDeltaDeg: round1(
      current.sagittal[current.sagittal.primarySide].extensionAngleDeg -
        baseline.sagittal[baseline.sagittal.primarySide].extensionAngleDeg
    ),
  };
}

export interface CombinedSessionInputs {
  anterior?: AlignmentAnalysisResult | null;
  sagittal?: AlignmentAnalysisResult | null;
  aromFlexDeg?: number | null;
  promFlexDeg?: number | null;
  extensionLagDeg?: number | null;
  functionalScreening?: Record<string, unknown> | null;
  assessedAt?: string;
  language?: "en" | "th";
}

export interface PTBaselineCombinedPayload extends PTBaselineDeformityPayload {
  pt_arom_flex?: number | null;
  pt_prom_flex?: number | null;
  pt_extension_lag_deg?: number | null;
  session_views: {
    anterior_captured: boolean;
    sagittal_captured: boolean;
    rom_captured: boolean;
    functional_captured: boolean;
  };
  clinical_implications: ClinicalImplicationItem[];
  functional_screening?: Record<string, unknown> | null;
}

function severityRank(severity: DeformitySeverity | null): number {
  if (severity === "severe") return 3;
  if (severity === "moderate") return 2;
  if (severity === "mild") return 1;
  return 0;
}

function implicationSeverityRank(severity: ClinicalImplicationItem["severity"]): number {
  if (severity === "high") return 3;
  if (severity === "caution") return 2;
  return 1;
}

function optionalFiniteRound1(value: number | null | undefined): number | null {
  return value != null && Number.isFinite(value) ? round1(value) : null;
}

function readFiniteNumber(
  record: Record<string, unknown> | null | undefined,
  key: string
): number | null {
  if (!record) return null;
  const val = record[key];
  return typeof val === "number" && Number.isFinite(val) ? val : null;
}

function extractFunctionalExtras(
  fs: Record<string, unknown> | null | undefined
): { fppaPeakDeg: number | null; pelvicDropDeg: number | null } {
  if (!fs) {
    return { fppaPeakDeg: null, pelvicDropDeg: null };
  }
  const fppaCandidates = [
    readFiniteNumber(fs, "fppaPeakDeg"),
    readFiniteNumber(fs, "peakFppaDeg"),
    readFiniteNumber(fs, "peakRightFppaDeg"),
    readFiniteNumber(fs, "peakLeftFppaDeg"),
  ].filter((v): v is number => v !== null);

  const fppaPeakDeg = fppaCandidates.length > 0 ? Math.max(...fppaCandidates) : null;
  const pelvicDropDeg =
    readFiniteNumber(fs, "pelvicDropDeg") ?? readFiniteNumber(fs, "maxPelvicDropDeg");

  return { fppaPeakDeg, pelvicDropDeg };
}

function buildCombinedDeformityNote(
  anterior: AlignmentAnalysisResult,
  sagittal: AlignmentAnalysisResult,
  lang: "en" | "th"
): string {
  const antNote = buildDeformityNote(anterior, lang);
  const sagNote = buildDeformityNote(sagittal, lang);
  if (lang === "th") {
    const stripDisclaimer = (note: string) =>
      note.replace(CLINICAL_DISCLAIMER_TH, "").trim().replace(/\.$/, "");
    return `${stripDisclaimer(antNote)} | ${stripDisclaimer(sagNote)}. ${CLINICAL_DISCLAIMER_TH}`;
  }
  const suffix = "Confirm with goniometer/radiograph.";
  const stripSuffix = (note: string) =>
    note.replace(suffix, "").trim().replace(/\.$/, "");
  return `${stripSuffix(antNote)} | ${stripSuffix(sagNote)}. ${suffix}`;
}

/**
 * Builds a backward-compatible multi-view PT baseline payload combining
 * anterior alignment, sagittal profile, ROM goniometry, and functional screening.
 */
export function buildCombinedPTSessionPayload(
  inputs: CombinedSessionInputs
): PTBaselineCombinedPayload {
  const { anterior, sagittal } = inputs;
  if (!anterior && !sagittal) {
    throw new Error(
      "At least one alignment view (anterior or sagittal) is required to build a combined PT session payload."
    );
  }

  const lang = inputs.language ?? "en";
  const assessedAt = inputs.assessedAt ?? new Date().toISOString();

  const aromFlex = optionalFiniteRound1(inputs.aromFlexDeg);
  const promFlex = optionalFiniteRound1(inputs.promFlexDeg);
  const extLag = optionalFiniteRound1(inputs.extensionLagDeg);
  const functionalScreening = inputs.functionalScreening ?? null;

  const { fppaPeakDeg, pelvicDropDeg } = extractFunctionalExtras(functionalScreening);
  const extras: ClinicalImplicationExtras = {
    aromFlexDeg: aromFlex,
    fppaPeakDeg,
    pelvicDropDeg,
  };

  // Resolve winning primary deformity across captured views.
  let winner: AlignmentAnalysisResult;
  if (anterior && sagittal) {
    const antAbnormal = anterior.primaryDeformity !== "none";
    const sagAbnormal = sagittal.primaryDeformity !== "none";
    if (antAbnormal && !sagAbnormal) {
      winner = anterior;
    } else if (sagAbnormal && !antAbnormal) {
      winner = sagittal;
    } else if (antAbnormal && sagAbnormal) {
      winner =
        severityRank(sagittal.primarySeverity) > severityRank(anterior.primarySeverity)
          ? sagittal
          : anterior;
    } else {
      winner = anterior;
    }
  } else {
    winner = (anterior ?? sagittal)!;
  }

  const basePayload = toPTBaselineDeformityPayload(winner, {
    assessedAt,
    language: lang,
  });

  // Merge bilateral leg payloads and note when both views are captured.
  const left =
    anterior && sagittal
      ? buildLegPayload(anterior.anterior.left, sagittal.sagittal.left)
      : basePayload.left;
  const right =
    anterior && sagittal
      ? buildLegPayload(anterior.anterior.right, sagittal.sagittal.right)
      : basePayload.right;
  const ptLldCue = anterior
    ? {
        pelvic_tilt_deg: anterior.anterior.pelvicTilt.tiltDeg,
        higher_side: anterior.anterior.pelvicTilt.higherSide,
        asymmetry_flag: anterior.anterior.pelvicTilt.asymmetryFlag,
      }
    : null;
  const ptDeformityNote =
    anterior && sagittal
      ? buildCombinedDeformityNote(anterior, sagittal, lang)
      : basePayload.pt_deformity_note;
  const calibrationUsed = anterior
    ? {
        left: anterior.anterior.left.qAngle.source === "calibrated_landmarks",
        right: anterior.anterior.right.qAngle.source === "calibrated_landmarks",
      }
    : basePayload.assessment_meta.calibration_used;

  // Combine and deduplicate clinical implications across all captured views.
  const deduped = new Map<string, ClinicalImplicationItem>();
  const viewsToCheck = [anterior, sagittal].filter(
    (v): v is AlignmentAnalysisResult => Boolean(v)
  );
  for (let i = 0; i < viewsToCheck.length; i++) {
    const viewItems = deriveSingleViewImplications(
      viewsToCheck[i],
      i === 0 ? extras : undefined
    );
    for (const item of viewItems) {
      const existing = deduped.get(item.id);
      if (
        !existing ||
        implicationSeverityRank(item.severity) >
          implicationSeverityRank(existing.severity)
      ) {
        deduped.set(item.id, item);
      }
    }
  }
  const clinicalImplications =
    deduped.size > 0
      ? Array.from(deduped.values())
      : [{ ...NEUTRAL_IMPLICATION_ITEM }];

  return {
    ...basePayload,
    pt_deformity_note: ptDeformityNote,
    pt_lld_cue: ptLldCue,
    assessment_meta: {
      ...basePayload.assessment_meta,
      calibration_used: calibrationUsed,
    },
    left,
    right,
    pt_arom_flex: aromFlex,
    pt_prom_flex: promFlex,
    pt_extension_lag_deg: extLag,
    session_views: {
      anterior_captured: Boolean(anterior),
      sagittal_captured: Boolean(sagittal),
      rom_captured: aromFlex != null || promFlex != null || extLag != null,
      functional_captured:
        functionalScreening != null && Object.keys(functionalScreening).length > 0,
    },
    clinical_implications: clinicalImplications,
    functional_screening: functionalScreening,
  };
}

