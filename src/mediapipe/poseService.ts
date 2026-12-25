import {
  FilesetResolver,
  PoseLandmarker,
  type NormalizedLandmark as MediaPipeLandmark,
} from "@mediapipe/tasks-vision";
import {
  POSE_LANDMARK_INDEX,
  type NormalizedLandmark,
} from "../biomechanics/kneeAlignment";

export type PoseRunningMode = "IMAGE" | "VIDEO";

export type PoseErrorCode =
  | "MODEL_LOAD_FAILED"
  | "CAMERA_DENIED"
  | "CAMERA_UNAVAILABLE"
  | "NO_POSE_DETECTED"
  | "DETECTION_FAILED";

export class PoseServiceError extends Error {
  readonly code: PoseErrorCode;
  readonly cause?: unknown;

  constructor(code: PoseErrorCode, message: string, cause?: unknown) {
    super(message);
    this.name = "PoseServiceError";
    this.code = code;
    this.cause = cause;
  }
}

export interface PoseDetectionSummary {
  landmarks: NormalizedLandmark[];
  delegate: "GPU" | "CPU";
  lowerBodyVisible: boolean;
  minLowerBodyVisibility: number;
}

export type CameraFacingMode = "environment" | "user";

/**
 * Builds standard getUserMedia constraints with ideal facing mode so desktop
 * webcams gracefully fall back when a rear camera is requested.
 */
export function buildCameraConstraints(
  facingMode: CameraFacingMode
): MediaStreamConstraints {
  return {
    audio: false,
    video: {
      facingMode: { ideal: facingMode },
      width: { ideal: 1280 },
      height: { ideal: 720 },
    },
  };
}

const DEFAULT_MEDIAPIPE_WASM_CDN =
  "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/wasm";
const DEFAULT_POSE_MODEL_URL =
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task";

function getOptionalViteEnv(key: string): string | undefined {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  const value = env?.[key];
  return typeof value === "string" && value.trim().length > 0
    ? value.trim()
    : undefined;
}

function getWasmUrl(): string {
  return getOptionalViteEnv("VITE_MEDIAPIPE_WASM_URL") ?? DEFAULT_MEDIAPIPE_WASM_CDN;
}

function getPoseModelUrl(): string {
  return getOptionalViteEnv("VITE_MEDIAPIPE_MODEL_URL") ?? DEFAULT_POSE_MODEL_URL;
}

interface CachedLandmarker {
  instance: PoseLandmarker;
  delegate: "GPU" | "CPU";
}

const cache: Partial<Record<PoseRunningMode, CachedLandmarker>> = {};
const inflight: Partial<Record<PoseRunningMode, Promise<CachedLandmarker>>> = {};

let wasmFilesetPromise: ReturnType<typeof FilesetResolver.forVisionTasks> | null =
  null;

function getWasmFileset() {
  if (!wasmFilesetPromise) {
    wasmFilesetPromise = FilesetResolver.forVisionTasks(getWasmUrl()).catch(
      (err) => {
        wasmFilesetPromise = null;
        throw err;
      }
    );
  }
  return wasmFilesetPromise;
}

async function createLandmarkerWithFallback(
  mode: PoseRunningMode
): Promise<CachedLandmarker> {
  let lastError: unknown;
  const vision = await getWasmFileset().catch((err) => {
    throw new PoseServiceError(
      "MODEL_LOAD_FAILED",
      "Unable to initialize MediaPipe WASM runtime. Check internet connectivity or use Demo Presets.",
      err
    );
  });

  const modelAssetPath = getPoseModelUrl();

  for (const delegate of ["GPU", "CPU"] as const) {
    try {
      const instance = await PoseLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath,
          delegate,
        },
        runningMode: mode,
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
        outputSegmentationMasks: false,
      });
      return { instance, delegate };
    } catch (err) {
      lastError = err;
    }
  }

  throw new PoseServiceError(
    "MODEL_LOAD_FAILED",
    "Failed to load Pose Landmarker model on both GPU and CPU delegates.",
    lastError
  );
}

/**
 * Lazily loads and caches a PoseLandmarker instance for the requested mode.
 * Attempts WebGL GPU acceleration first and transparently falls back to CPU.
 */
export async function getPoseLandmarker(
  mode: PoseRunningMode
): Promise<CachedLandmarker> {
  const existing = cache[mode];
  if (existing) {
    return existing;
  }
  const pending = inflight[mode];
  if (pending) {
    return pending;
  }
  const promise = createLandmarkerWithFallback(mode)
    .then((created) => {
      cache[mode] = created;
      delete inflight[mode];
      return created;
    })
    .catch((err) => {
      delete inflight[mode];
      throw err;
    });
  inflight[mode] = promise;
  return promise;
}

function toPlainLandmarks(raw: readonly MediaPipeLandmark[]): NormalizedLandmark[] {
  return raw.map((lm) => ({
    x: lm.x,
    y: lm.y,
    z: lm.z,
    visibility: lm.visibility ?? 1,
  }));
}

/**
 * Checks whether bilateral hip, knee, and ankle landmarks meet minimum visibility.
 */
export function evaluateLowerBodyVisibility(
  landmarks: readonly NormalizedLandmark[],
  minVisibility = 0.35
): { lowerBodyVisible: boolean; minLowerBodyVisibility: number } {
  const indices = [
    POSE_LANDMARK_INDEX.LEFT_HIP,
    POSE_LANDMARK_INDEX.RIGHT_HIP,
    POSE_LANDMARK_INDEX.LEFT_KNEE,
    POSE_LANDMARK_INDEX.RIGHT_KNEE,
    POSE_LANDMARK_INDEX.LEFT_ANKLE,
    POSE_LANDMARK_INDEX.RIGHT_ANKLE,
  ];
  let minVis = 1;
  for (const idx of indices) {
    const lm = landmarks[idx];
    const vis = lm?.visibility ?? 0;
    if (vis < minVis) minVis = vis;
  }
  return {
    lowerBodyVisible: minVis >= minVisibility,
    minLowerBodyVisibility: Math.round(minVis * 100) / 100,
  };
}

/**
 * Runs MediaPipe Pose Landmarker on a static image element or canvas.
 */
export async function detectPoseFromImage(
  image: HTMLImageElement | HTMLCanvasElement | ImageBitmap
): Promise<PoseDetectionSummary> {
  const { instance, delegate } = await getPoseLandmarker("IMAGE");
  try {
    const result = instance.detect(image);
    const first = result.landmarks?.[0];
    if (!first || first.length < 33) {
      throw new PoseServiceError(
        "NO_POSE_DETECTED",
        "No full standing pose detected. Ensure hips, knees, and ankles are clearly visible."
      );
    }
    const landmarks = toPlainLandmarks(first);
    const vis = evaluateLowerBodyVisibility(landmarks);
    return {
      landmarks,
      delegate,
      ...vis,
    };
  } catch (err) {
    if (err instanceof PoseServiceError) throw err;
    throw new PoseServiceError(
      "DETECTION_FAILED",
      "Pose inference failed on the selected image.",
      err
    );
  }
}

/**
 * Runs MediaPipe Pose Landmarker on a single video frame for real-time tracking.
 */
export function detectPoseFromVideoFrame(
  landmarker: PoseLandmarker,
  video: HTMLVideoElement,
  timestampMs: number,
  delegate: "GPU" | "CPU"
): PoseDetectionSummary | null {
  try {
    const result = landmarker.detectForVideo(video, timestampMs);
    const first = result.landmarks?.[0];
    if (!first || first.length < 33) {
      return null;
    }
    const landmarks = toPlainLandmarks(first);
    const vis = evaluateLowerBodyVisibility(landmarks);
    return {
      landmarks,
      delegate,
      ...vis,
    };
  } catch {
    return null;
  }
}

/**
 * Maps browser getUserMedia exceptions into clear PoseServiceError codes.
 */
export function mapCameraError(err: unknown): PoseServiceError {
  if (err instanceof PoseServiceError) return err;
  if (err instanceof DOMException) {
    if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
      return new PoseServiceError(
        "CAMERA_DENIED",
        "Camera permission was denied. Enable camera access or switch to Upload Photo / Demo Presets.",
        err
      );
    }
    if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
      return new PoseServiceError(
        "CAMERA_UNAVAILABLE",
        "No camera device was found on this system. Try Upload Photo or Demo Presets.",
        err
      );
    }
  }
  return new PoseServiceError(
    "CAMERA_UNAVAILABLE",
    "Unable to start webcam stream. Try Upload Photo or Demo Presets.",
    err
  );
}

/**
 * Releases cached MediaPipe PoseLandmarker instances.
 */
export function disposePoseLandmarkers(): void {
  for (const mode of ["IMAGE", "VIDEO"] as const) {
    const cached = cache[mode];
    if (cached) {
      try {
        cached.instance.close();
      } catch {
        // Ignore teardown errors during unmount/dispose.
      }
      delete cache[mode];
    }
    delete inflight[mode];
  }
}
