import type {
  DeformitySeverity,
  NormalizedLandmark,
  PTDeformityType,
  PatientSex,
  ViewPlane,
} from "../biomechanics/kneeAlignment";

export const VISIT_HISTORY_STORAGE_KEY = "bodypose-visits-v1";
export const MAX_VISIT_HISTORY = 10;

export interface SavedVisitSnapshot {
  id: string;
  savedAt: string;
  label: string;
  viewPlane: ViewPlane;
  patientSex: PatientSex;
  aspectRatio: number;
  primaryDeformity: PTDeformityType;
  primarySeverity: DeformitySeverity | null;
  coronalRightDeg: number;
  coronalLeftDeg: number;
  qAngleRightDeg: number;
  qAngleLeftDeg: number;
  pelvicTiltDeg: number;
  sagittalExtDeg: number;
  aromFlexDeg?: number;
  promFlexDeg?: number;
  landmarks: NormalizedLandmark[];
}

export type SaveVisitSnapshotInput = Omit<
  SavedVisitSnapshot,
  "id" | "savedAt"
> & {
  id?: string;
  savedAt?: string;
};

const VALID_VIEW_PLANES = new Set<ViewPlane>(["anterior", "sagittal"]);
const VALID_SEXES = new Set<PatientSex>(["female", "male"]);
const VALID_DEFORMITIES = new Set<PTDeformityType>([
  "none",
  "varus",
  "valgus",
  "flexion_contracture",
  "recurvatum",
]);
const VALID_SEVERITIES = new Set<DeformitySeverity>([
  "mild",
  "moderate",
  "severe",
]);

function getLocalStorageSafe(): Storage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }
    return window.localStorage;
  } catch {
    return null;
  }
}

function generateVisitId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `visit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Strips any unexpected fields so only PDPA-safe numeric pose coordinates are stored.
 */
function sanitizeLandmarks(
  landmarks: readonly NormalizedLandmark[]
): NormalizedLandmark[] {
  return landmarks.map((lm) => {
    const clean: NormalizedLandmark = {
      x: Number.isFinite(lm.x) ? lm.x : 0,
      y: Number.isFinite(lm.y) ? lm.y : 0,
    };
    if (isFiniteNumber(lm.z)) {
      clean.z = lm.z;
    }
    if (isFiniteNumber(lm.visibility)) {
      clean.visibility = lm.visibility;
    }
    return clean;
  });
}

function sanitizeSnapshot(raw: unknown): SavedVisitSnapshot | null {
  if (!raw || typeof raw !== "object") {
    return null;
  }
  const obj = raw as Record<string, unknown>;

  if (
    typeof obj.id !== "string" ||
    obj.id.length === 0 ||
    typeof obj.savedAt !== "string" ||
    obj.savedAt.length === 0 ||
    typeof obj.label !== "string" ||
    !VALID_VIEW_PLANES.has(obj.viewPlane as ViewPlane) ||
    !VALID_SEXES.has(obj.patientSex as PatientSex) ||
    !isFiniteNumber(obj.aspectRatio) ||
    !VALID_DEFORMITIES.has(obj.primaryDeformity as PTDeformityType) ||
    (obj.primarySeverity !== null &&
      !VALID_SEVERITIES.has(obj.primarySeverity as DeformitySeverity)) ||
    !isFiniteNumber(obj.coronalRightDeg) ||
    !isFiniteNumber(obj.coronalLeftDeg) ||
    !isFiniteNumber(obj.qAngleRightDeg) ||
    !isFiniteNumber(obj.qAngleLeftDeg) ||
    !isFiniteNumber(obj.pelvicTiltDeg) ||
    !isFiniteNumber(obj.sagittalExtDeg) ||
    !Array.isArray(obj.landmarks)
  ) {
    return null;
  }

  const validLandmarks = obj.landmarks.every(
    (item) =>
      item &&
      typeof item === "object" &&
      isFiniteNumber((item as Record<string, unknown>).x) &&
      isFiniteNumber((item as Record<string, unknown>).y)
  );
  if (!validLandmarks) {
    return null;
  }

  const sanitized: SavedVisitSnapshot = {
    id: obj.id,
    savedAt: obj.savedAt,
    label: obj.label,
    viewPlane: obj.viewPlane as ViewPlane,
    patientSex: obj.patientSex as PatientSex,
    aspectRatio: obj.aspectRatio,
    primaryDeformity: obj.primaryDeformity as PTDeformityType,
    primarySeverity: obj.primarySeverity as DeformitySeverity | null,
    coronalRightDeg: obj.coronalRightDeg,
    coronalLeftDeg: obj.coronalLeftDeg,
    qAngleRightDeg: obj.qAngleRightDeg,
    qAngleLeftDeg: obj.qAngleLeftDeg,
    pelvicTiltDeg: obj.pelvicTiltDeg,
    sagittalExtDeg: obj.sagittalExtDeg,
    landmarks: sanitizeLandmarks(obj.landmarks as NormalizedLandmark[]),
  };

  if (isFiniteNumber(obj.aromFlexDeg)) {
    sanitized.aromFlexDeg = obj.aromFlexDeg;
  }
  if (isFiniteNumber(obj.promFlexDeg)) {
    sanitized.promFlexDeg = obj.promFlexDeg;
  }

  return sanitized;
}

function writeVisitHistory(visits: SavedVisitSnapshot[]): void {
  const storage = getLocalStorageSafe();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(VISIT_HISTORY_STORAGE_KEY, JSON.stringify(visits));
  } catch {
    // Ignore storage quota or restricted-context write failures safely.
  }
}

/**
 * Loads PDPA-safe landmark-only visit snapshots (newest first, capped at 10).
 */
export function loadVisitHistory(): SavedVisitSnapshot[] {
  const storage = getLocalStorageSafe();
  if (!storage) {
    return [];
  }
  try {
    const raw = storage.getItem(VISIT_HISTORY_STORAGE_KEY);
    if (!raw) {
      return [];
    }
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    const result: SavedVisitSnapshot[] = [];
    for (const item of parsed) {
      const clean = sanitizeSnapshot(item);
      if (clean) {
        result.push(clean);
      }
      if (result.length >= MAX_VISIT_HISTORY) {
        break;
      }
    }
    return result;
  } catch {
    return [];
  }
}

/**
 * Saves a landmark-only visit snapshot (never photo blobs), newest first, max 10 entries.
 */
export function saveVisitSnapshot(
  input: SaveVisitSnapshotInput
): SavedVisitSnapshot[] {
  const snapshot: SavedVisitSnapshot = {
    id: input.id ?? generateVisitId(),
    savedAt: input.savedAt ?? new Date().toISOString(),
    label: input.label,
    viewPlane: input.viewPlane,
    patientSex: input.patientSex,
    aspectRatio: input.aspectRatio,
    primaryDeformity: input.primaryDeformity,
    primarySeverity: input.primarySeverity,
    coronalRightDeg: input.coronalRightDeg,
    coronalLeftDeg: input.coronalLeftDeg,
    qAngleRightDeg: input.qAngleRightDeg,
    qAngleLeftDeg: input.qAngleLeftDeg,
    pelvicTiltDeg: input.pelvicTiltDeg,
    sagittalExtDeg: input.sagittalExtDeg,
    landmarks: sanitizeLandmarks(input.landmarks),
  };

  if (isFiniteNumber(input.aromFlexDeg)) {
    snapshot.aromFlexDeg = input.aromFlexDeg;
  }
  if (isFiniteNumber(input.promFlexDeg)) {
    snapshot.promFlexDeg = input.promFlexDeg;
  }

  const existing = loadVisitHistory().filter((item) => item.id !== snapshot.id);
  const next = [snapshot, ...existing].slice(0, MAX_VISIT_HISTORY);
  writeVisitHistory(next);
  return next;
}

/**
 * Deletes a visit snapshot by ID and returns the remaining history.
 */
export function deleteVisitSnapshot(id: string): SavedVisitSnapshot[] {
  const next = loadVisitHistory().filter((item) => item.id !== id);
  writeVisitHistory(next);
  return next;
}

/**
 * Clears all saved visit snapshots from localStorage.
 */
export function clearVisitHistory(): void {
  const storage = getLocalStorageSafe();
  if (!storage) {
    return;
  }
  try {
    storage.removeItem(VISIT_HISTORY_STORAGE_KEY);
  } catch {
    // Ignore storage removal errors in restricted browser contexts.
  }
}
