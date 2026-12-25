import {
  POSE_LANDMARK_INDEX,
  type NormalizedLandmark,
  type ViewPlane,
} from "./kneeAlignment";

export type CaptureQualityStatus = "good" | "fair" | "poor";

export interface CaptureQualityInput {
  landmarks: readonly NormalizedLandmark[];
  viewPlane: ViewPlane;
  aspectRatio?: number;
  cameraTiltDeg?: number | null;
}

export interface CaptureQualityReport {
  status: CaptureQualityStatus;
  scorePct: number;
  visibilityOk: boolean;
  framingOk: boolean;
  orientationOk: boolean;
  cameraLevelOk: boolean;
  minLowerBodyVisibility: number;
  bodyHeightRatio: number;
  scaledHipWidth: number;
  warnings_en: string[];
  warnings_th: string[];
}

const VISIBILITY_GOOD_MIN = 0.55;
const VISIBILITY_FAIR_MIN = 0.35;
const BODY_HEIGHT_MIN = 0.45;
const BODY_HEIGHT_MAX = 0.92;
const MARGIN_MIN = 0.03;
const MARGIN_MAX = 0.97;
const ANTERIOR_HIP_WIDTH_MIN = 0.08;
const ANTERIOR_SHOULDER_WIDTH_MIN = 0.06;
const ANTERIOR_SHOULDER_HIP_RATIO_MIN = 0.5;
const ANTERIOR_SHOULDER_HIP_RATIO_MAX = 2.4;
const SAGITTAL_HIP_WIDTH_MAX = 0.11;
const CAMERA_TILT_OK_MAX_DEG = 3;
const CAMERA_TILT_FAIR_MAX_DEG = 6;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round2(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

function isValidLm(lm: NormalizedLandmark | undefined): lm is NormalizedLandmark {
  return Boolean(lm && Number.isFinite(lm.x) && Number.isFinite(lm.y));
}

function lmVis(lm: NormalizedLandmark): number {
  return lm.visibility !== undefined && Number.isFinite(lm.visibility)
    ? clamp(lm.visibility, 0, 1)
    : 1;
}

function meanVis(lms: readonly NormalizedLandmark[]): number {
  if (lms.length === 0) return 0;
  const total = lms.reduce((acc, lm) => acc + lmVis(lm), 0);
  return total / lms.length;
}

function inBounds(lm: NormalizedLandmark, min: number, max: number): boolean {
  return lm.x >= min && lm.x <= max && lm.y >= min && lm.y <= max;
}

/**
 * Evaluates pose framing, lower-body visibility, view-plane body orientation,
 * and optional camera tilt level to guide reliable standing capture.
 */
export function evaluateCaptureQuality(
  input: CaptureQualityInput
): CaptureQualityReport {
  const { landmarks, viewPlane, cameraTiltDeg } = input;
  const safeAspect =
    input.aspectRatio && input.aspectRatio > 0 && Number.isFinite(input.aspectRatio)
      ? input.aspectRatio
      : 1;

  const lShoulder = landmarks[POSE_LANDMARK_INDEX.LEFT_SHOULDER];
  const rShoulder = landmarks[POSE_LANDMARK_INDEX.RIGHT_SHOULDER];
  const lHip = landmarks[POSE_LANDMARK_INDEX.LEFT_HIP];
  const rHip = landmarks[POSE_LANDMARK_INDEX.RIGHT_HIP];
  const lKnee = landmarks[POSE_LANDMARK_INDEX.LEFT_KNEE];
  const rKnee = landmarks[POSE_LANDMARK_INDEX.RIGHT_KNEE];
  const lAnkle = landmarks[POSE_LANDMARK_INDEX.LEFT_ANKLE];
  const rAnkle = landmarks[POSE_LANDMARK_INDEX.RIGHT_ANKLE];

  if (
    !isValidLm(lHip) ||
    !isValidLm(rHip) ||
    !isValidLm(lKnee) ||
    !isValidLm(rKnee) ||
    !isValidLm(lAnkle) ||
    !isValidLm(rAnkle)
  ) {
    return {
      status: "poor",
      scorePct: 0,
      visibilityOk: false,
      framingOk: false,
      orientationOk: false,
      cameraLevelOk:
        cameraTiltDeg == null || !Number.isFinite(cameraTiltDeg)
          ? true
          : Math.abs(cameraTiltDeg) <= CAMERA_TILT_OK_MAX_DEG,
      minLowerBodyVisibility: 0,
      bodyHeightRatio: 0,
      scaledHipWidth: 0,
      warnings_en: [
        "Required hip, knee, or ankle landmarks are missing. Step fully into the camera frame.",
      ],
      warnings_th: [
        "ตรวจไม่พบจุดข้อสะโพก เข่า หรือข้อเท้าครบถ้วน กรุณาถอยเข้าให้อยู่ในกรอบภาพทั้งหมด",
      ],
    };
  }

  const warnings_en: string[] = [];
  const warnings_th: string[] = [];

  // Select primary leg in sagittal view so an occluded far leg does not penalize side capture.
  const rightLeg = [rHip, rKnee, rAnkle];
  const leftLeg = [lHip, lKnee, lAnkle];
  const primarySideIsRight = meanVis(rightLeg) >= meanVis(leftLeg);
  const primaryLeg = primarySideIsRight ? rightLeg : leftLeg;
  const primaryShoulder = primarySideIsRight ? rShoulder : lShoulder;

  // 1. Visibility check (30 pts)
  const visTargets =
    viewPlane === "sagittal" ? primaryLeg : [...rightLeg, ...leftLeg];
  const minLowerBodyVisibility = round2(Math.min(...visTargets.map(lmVis)));
  let visibilityOk = false;
  let visScore = 0;

  if (minLowerBodyVisibility >= VISIBILITY_GOOD_MIN) {
    visibilityOk = true;
    visScore = 30;
  } else if (minLowerBodyVisibility >= VISIBILITY_FAIR_MIN) {
    visibilityOk = false;
    visScore = 18;
    warnings_en.push(
      "Lower-body landmark visibility is moderate. Improve lighting and avoid loose clothing over knees."
    );
    warnings_th.push(
      "ความชัดของจุดข้อช่วงล่างอยู่ในระดับปานกลาง กรุณาเพิ่มแสงสว่างและหลีกเลี่ยงเสื้อผ้าหลวมปิดข้อเข่า"
    );
  } else {
    visibilityOk = false;
    visScore = 0;
    warnings_en.push(
      "Lower-body visibility is too low. Ensure hips, knees, and ankles are clearly visible."
    );
    warnings_th.push(
      "ความชัดของจุดข้อช่วงล่างต่ำเกินไป กรุณาให้เห็นสะโพก เข่า และข้อเท้าชัดเจน"
    );
  }

  // 2. Framing check (30 pts)
  const validShoulders = [lShoulder, rShoulder].filter(isValidLm);
  const topY =
    viewPlane === "sagittal" && isValidLm(primaryShoulder)
      ? primaryShoulder.y
      : validShoulders.length > 0
        ? validShoulders.reduce((acc, lm) => acc + lm.y, 0) / validShoulders.length
        : (lHip.y + rHip.y) / 2;

  const bottomY =
    viewPlane === "sagittal"
      ? primaryLeg[2].y
      : (lAnkle.y + rAnkle.y) / 2;

  const bodyHeightRatio = round2(Math.max(0, bottomY - topY));
  const framingTargets =
    viewPlane === "sagittal"
      ? [...primaryLeg, ...(isValidLm(primaryShoulder) ? [primaryShoulder] : [])]
      : [...rightLeg, ...leftLeg, ...validShoulders];

  const allInsideMargins = framingTargets.every((lm) =>
    inBounds(lm, MARGIN_MIN, MARGIN_MAX)
  );
  const allInsideLooseMargins = framingTargets.every((lm) =>
    inBounds(lm, 0.01, 0.99)
  );
  const heightOk =
    bodyHeightRatio >= BODY_HEIGHT_MIN && bodyHeightRatio <= BODY_HEIGHT_MAX;
  const heightFair = bodyHeightRatio >= 0.32 && bodyHeightRatio <= 0.97;

  let framingOk = false;
  let framingScore = 0;
  if (heightOk && allInsideMargins) {
    framingOk = true;
    framingScore = 30;
  } else {
    framingOk = false;
    framingScore = heightFair && allInsideLooseMargins ? 15 : 0;
    if (!heightOk) {
      if (bodyHeightRatio < BODY_HEIGHT_MIN) {
        warnings_en.push(
          "Subject is too far from the camera. Move closer so the body fills 45%-92% of frame height."
        );
        warnings_th.push(
          "ผู้ป่วยอยู่ไกลจากกล้องเกินไป กรุณาขยับเข้าใกล้ให้ลำตัวสูงประมาณ 45%-92% ของภาพ"
        );
      } else {
        warnings_en.push(
          "Subject is too close to the camera. Step back so shoulders and ankles fit comfortably."
        );
        warnings_th.push(
          "ผู้ป่วยอยู่ใกล้กล้องเกินไป กรุณาถอยหลังเล็กน้อยให้เห็นหัวไหล่ถึงข้อเท้าไม่ชิดขอบภาพ"
        );
      }
    }
    if (!allInsideMargins) {
      warnings_en.push(
        "Key joints are near the image edge. Center the patient inside the safe frame margin."
      );
      warnings_th.push(
        "จุดข้อสำคัญอยู่ชิดขอบภาพเกินไป กรุณาจัดผู้ป่วยให้อยู่กึ่งกลางกรอบภาพ"
      );
    }
  }

  // 3. Orientation check (25 pts)
  const scaledHipWidth = round2(Math.abs(lHip.x - rHip.x) * safeAspect);
  const scaledShoulderWidth =
    isValidLm(lShoulder) && isValidLm(rShoulder)
      ? Math.abs(lShoulder.x - rShoulder.x) * safeAspect
      : scaledHipWidth;

  let orientationOk = false;
  let orientationScore = 0;

  if (viewPlane === "anterior") {
    const hipWideEnough = scaledHipWidth >= ANTERIOR_HIP_WIDTH_MIN;
    const shoulderWideEnough = scaledShoulderWidth >= ANTERIOR_SHOULDER_WIDTH_MIN;
    const ratio = scaledHipWidth > 1e-4 ? scaledShoulderWidth / scaledHipWidth : 0;
    const notTwisted =
      shoulderWideEnough &&
      ratio >= ANTERIOR_SHOULDER_HIP_RATIO_MIN &&
      ratio <= ANTERIOR_SHOULDER_HIP_RATIO_MAX;

    if (hipWideEnough && notTwisted) {
      orientationOk = true;
      orientationScore = 25;
    } else {
      orientationOk = false;
      orientationScore = scaledHipWidth >= 0.05 ? 5 : 0;
      warnings_en.push(
        "Body orientation does not appear squarely front-facing. Stand facing directly toward the camera."
      );
      warnings_th.push(
        "ทิศทางลำตัวไม่ตรงด้านหน้า กรุณายืนหันหน้าเข้าหากล้องโดยตรงไม่บิดตัว"
      );
    }
  } else {
    if (scaledHipWidth <= SAGITTAL_HIP_WIDTH_MAX) {
      orientationOk = true;
      orientationScore = 25;
    } else {
      orientationOk = false;
      orientationScore = scaledHipWidth <= 0.16 ? 5 : 0;
      warnings_en.push(
        "Body appears angled toward the camera for a sagittal view. Turn fully sideways (90 deg profile)."
      );
      warnings_th.push(
        "ลำตัวหันเอียงเข้าหากล้องมากเกินไปสำหรับมุมด้านข้าง กรุณาหันข้างตั้งฉาก 90°"
      );
    }
  }

  // 4. Camera level check (15 pts)
  let cameraLevelOk = true;
  let levelScore = 15;
  if (cameraTiltDeg != null && Number.isFinite(cameraTiltDeg)) {
    const absTilt = Math.abs(cameraTiltDeg);
    if (absTilt <= CAMERA_TILT_OK_MAX_DEG) {
      cameraLevelOk = true;
      levelScore = 15;
    } else {
      cameraLevelOk = false;
      levelScore = absTilt <= CAMERA_TILT_FAIR_MAX_DEG ? 7 : 0;
      warnings_en.push(
        `Camera tilt is ${absTilt.toFixed(1)} deg. Keep the device level within ±3 deg.`
      );
      warnings_th.push(
        `กล้องเอียง ${absTilt.toFixed(1)}° กรุณาถือหรือตั้งอุปกรณ์ให้ได้ระดับไม่เกิน ±3°`
      );
    }
  }

  const scorePct = clamp(
    Math.round(visScore + framingScore + orientationScore + levelScore),
    0,
    100
  );

  let status: CaptureQualityStatus;
  if (minLowerBodyVisibility < VISIBILITY_FAIR_MIN || scorePct < 55) {
    status = "poor";
  } else if (
    visibilityOk &&
    framingOk &&
    orientationOk &&
    cameraLevelOk &&
    scorePct >= 80
  ) {
    status = "good";
  } else {
    status = "fair";
  }

  return {
    status,
    scorePct,
    visibilityOk,
    framingOk,
    orientationOk,
    cameraLevelOk,
    minLowerBodyVisibility,
    bodyHeightRatio,
    scaledHipWidth,
    warnings_en,
    warnings_th,
  };
}
