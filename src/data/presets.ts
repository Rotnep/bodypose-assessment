import {
  POSE_LANDMARK_INDEX,
  type NormalizedLandmark,
  type ViewPlane,
} from "../biomechanics/kneeAlignment";

export type PresetId =
  | "normal"
  | "varus"
  | "valgus"
  | "asymmetric_varus"
  | "sagittal_flexion";

export interface SamplePreset {
  id: PresetId;
  viewPlane: ViewPlane;
  aspectRatio: number;
  label_en: string;
  label_th: string;
  short_en: string;
  short_th: string;
  summary_en: string;
  summary_th: string;
  landmarks: NormalizedLandmark[];
}

export const DEMO_STAGE_ASPECT_RATIO = 480 / 560;

function makePose(
  overrides: Partial<Record<number, NormalizedLandmark>>
): NormalizedLandmark[] {
  const base: NormalizedLandmark[] = Array.from({ length: 33 }, () => ({
    x: 0.5,
    y: 0.5,
    z: 0,
    visibility: 0.85,
  }));

  const defaults: Record<number, NormalizedLandmark> = {
    [POSE_LANDMARK_INDEX.NOSE]: { x: 0.5, y: 0.06, visibility: 0.99 },
    [POSE_LANDMARK_INDEX.RIGHT_SHOULDER]: { x: 0.34, y: 0.12, visibility: 0.99 },
    [POSE_LANDMARK_INDEX.LEFT_SHOULDER]: { x: 0.66, y: 0.12, visibility: 0.99 },
    [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.365, y: 0.24, visibility: 0.99 },
    [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.635, y: 0.24, visibility: 0.99 },
    [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.38, y: 0.56, visibility: 0.99 },
    [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.62, y: 0.56, visibility: 0.99 },
    [POSE_LANDMARK_INDEX.RIGHT_ANKLE]: { x: 0.394, y: 0.86, visibility: 0.99 },
    [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { x: 0.606, y: 0.86, visibility: 0.99 },
    [POSE_LANDMARK_INDEX.RIGHT_HEEL]: { x: 0.405, y: 0.895, visibility: 0.96 },
    [POSE_LANDMARK_INDEX.LEFT_HEEL]: { x: 0.595, y: 0.895, visibility: 0.96 },
    [POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX]: { x: 0.355, y: 0.918, visibility: 0.96 },
    [POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX]: { x: 0.645, y: 0.918, visibility: 0.96 },
  };

  for (const [idx, lm] of Object.entries(defaults)) {
    base[Number(idx)] = lm;
  }
  for (const [idx, lm] of Object.entries(overrides)) {
    if (lm) {
      base[Number(idx)] = lm;
    }
  }
  return base;
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "normal",
    viewPlane: "anterior",
    aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    label_en: "Normal Alignment",
    label_th: "แนวขาปกติ (Normal)",
    short_en: "Normal",
    short_th: "ปกติ",
    summary_en: "Collinear hip-knee-ankle mechanical axis with balanced pelvis.",
    summary_th: "แนวแกนสะโพก-เข่า-ข้อเท้าตรงสมดุล ระดับเชิงกรานเท่ากัน",
    landmarks: makePose({
      [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.37, y: 0.24, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.63, y: 0.24, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.382, y: 0.56, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.618, y: 0.56, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_ANKLE]: { x: 0.394, y: 0.86, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { x: 0.606, y: 0.86, visibility: 0.99 },
    }),
  },
  {
    id: "varus",
    viewPlane: "anterior",
    aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    label_en: "Genu Varus (O-Leg)",
    label_th: "เข่าโก่ง (Genu Varus)",
    short_en: "Genu Varus",
    short_th: "เข่าโก่ง (O-Leg)",
    summary_en: "Bilateral outward knee bowing with medial joint line compression pattern.",
    summary_th: "ข้อเข่าทั้งสองข้างโก่งออกด้านนอก ลักษณะคล้ายขา O",
    landmarks: makePose({
      [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.37, y: 0.24, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.63, y: 0.24, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.351, y: 0.56, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.649, y: 0.56, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_ANKLE]: { x: 0.39, y: 0.86, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { x: 0.61, y: 0.86, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_HEEL]: { x: 0.405, y: 0.895, visibility: 0.96 },
      [POSE_LANDMARK_INDEX.LEFT_HEEL]: { x: 0.595, y: 0.895, visibility: 0.96 },
      [POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX]: { x: 0.355, y: 0.918, visibility: 0.96 },
      [POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX]: { x: 0.645, y: 0.918, visibility: 0.96 },
    }),
  },
  {
    id: "valgus",
    viewPlane: "anterior",
    aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    label_en: "Genu Valgus (X-Leg)",
    label_th: "เข่ากาง (Genu Valgus)",
    short_en: "Genu Valgus",
    short_th: "เข่ากาง (X-Leg)",
    summary_en: "Bilateral inward knee valgus collapse with elevated patellar Q-angle.",
    summary_th: "ข้อเข่าทั้งสองข้างเอียงชิดด้านใน (ขา X) และค่า Q-angle สูงขึ้น",
    landmarks: makePose({
      [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.355, y: 0.24, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.645, y: 0.24, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.386, y: 0.56, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.614, y: 0.56, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_ANKLE]: { x: 0.35, y: 0.86, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { x: 0.65, y: 0.86, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_HEEL]: { x: 0.365, y: 0.895, visibility: 0.96 },
      [POSE_LANDMARK_INDEX.LEFT_HEEL]: { x: 0.635, y: 0.895, visibility: 0.96 },
      [POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX]: { x: 0.312, y: 0.918, visibility: 0.96 },
      [POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX]: { x: 0.688, y: 0.918, visibility: 0.96 },
    }),
  },
  {
    id: "asymmetric_varus",
    viewPlane: "anterior",
    aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    label_en: "Asymmetric Varus + Pelvic Tilt",
    label_th: "เข่าโก่งข้างเดียว + เชิงกรานเอียง",
    short_en: "Asymmetric + Tilt",
    short_th: "ไม่สมมาตร + เอียง",
    summary_en: "Right moderate varus with elevated right hip line signaling apparent LLD screening cue.",
    summary_th: "เข่าขวาโก่งระดับปานกลางร่วมกับสะโพกขวาสูงกว่าซ้าย ควรคัดกรองความยาวขา",
    landmarks: makePose({
      [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.368, y: 0.222, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.632, y: 0.242, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.342, y: 0.552, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.625, y: 0.56, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_ANKLE]: { x: 0.39, y: 0.858, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { x: 0.618, y: 0.86, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_HEEL]: { x: 0.402, y: 0.892, visibility: 0.96 },
      [POSE_LANDMARK_INDEX.LEFT_HEEL]: { x: 0.606, y: 0.895, visibility: 0.96 },
      [POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX]: { x: 0.352, y: 0.914, visibility: 0.96 },
      [POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX]: { x: 0.654, y: 0.918, visibility: 0.96 },
    }),
  },
  {
    id: "sagittal_flexion",
    viewPlane: "sagittal",
    aspectRatio: DEMO_STAGE_ASPECT_RATIO,
    label_en: "Sagittal Flexion Contracture",
    label_th: "ด้านข้าง: ข้อเข่างอติด (Flexion Contracture)",
    short_en: "Flexion Contracture",
    short_th: "เข่างอติด",
    summary_en: "Side profile facing right showing incomplete standing knee extension (~14° flexion).",
    summary_th: "ภาพด้านข้างหันขวา แสดงภาวะเหยียดเข่าไม่สุดในท่ายืน (งอประมาณ 14°)",
    landmarks: makePose({
      [POSE_LANDMARK_INDEX.NOSE]: { x: 0.54, y: 0.06, visibility: 0.95 },
      [POSE_LANDMARK_INDEX.RIGHT_SHOULDER]: { x: 0.48, y: 0.12, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.LEFT_SHOULDER]: { x: 0.46, y: 0.125, visibility: 0.55 },
      // Primary visible right leg facing RIGHT
      [POSE_LANDMARK_INDEX.RIGHT_HIP]: { x: 0.47, y: 0.24, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_KNEE]: { x: 0.515, y: 0.56, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_ANKLE]: { x: 0.468, y: 0.855, visibility: 0.99 },
      [POSE_LANDMARK_INDEX.RIGHT_HEEL]: { x: 0.43, y: 0.892, visibility: 0.98 },
      [POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX]: { x: 0.585, y: 0.896, visibility: 0.98 },
      // Far left leg occluded / background reference
      [POSE_LANDMARK_INDEX.LEFT_HIP]: { x: 0.455, y: 0.245, visibility: 0.55 },
      [POSE_LANDMARK_INDEX.LEFT_KNEE]: { x: 0.495, y: 0.565, visibility: 0.55 },
      [POSE_LANDMARK_INDEX.LEFT_ANKLE]: { x: 0.452, y: 0.858, visibility: 0.55 },
      [POSE_LANDMARK_INDEX.LEFT_HEEL]: { x: 0.415, y: 0.894, visibility: 0.5 },
      [POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX]: { x: 0.565, y: 0.898, visibility: 0.5 },
    }),
  },
];

export function cloneLandmarks(lms: readonly NormalizedLandmark[]): NormalizedLandmark[] {
  return lms.map((lm) => ({ ...lm }));
}
