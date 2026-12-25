import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CircleDot,
  FlipHorizontal2,
  Loader2,
  SwitchCamera,
} from "lucide-react";
import {
  POSE_LANDMARK_INDEX,
  analyzeLowerLimbAlignment,
  computeMedianLandmarks,
  extractFacePrivacyRegion,
  type NormalizedLandmark,
  type PatientSex,
  type ViewPlane,
} from "../biomechanics/kneeAlignment";
import {
  evaluateCaptureQuality,
  type CaptureQualityReport,
} from "../biomechanics/captureQuality";
import {
  PoseServiceError,
  buildCameraConstraints,
  detectPoseFromVideoFrame,
  getPoseLandmarker,
  mapCameraError,
  type CameraFacingMode,
} from "../mediapipe/poseService";
import type { AppLanguage, UIStrings } from "../i18n/translations";

interface WebcamPanelProps {
  patientSex: PatientSex;
  viewPlane: ViewPlane;
  strings: UIStrings;
  language?: AppLanguage;
  faceBlurEnabled?: boolean;
  onCaptureSnapshot: (payload: {
    imageDataUrl: string;
    landmarks: NormalizedLandmark[];
    aspectRatio: number;
  }) => void;
  onLiveLandmarks: (landmarks: NormalizedLandmark[] | null, aspectRatio: number) => void;
}

const STABILIZE_TARGET_FRAMES = 15;
const STABILIZE_TIMEOUT_MS = 1600;
const QUALITY_UPDATE_INTERVAL_MS = 180;

const ANTERIOR_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [POSE_LANDMARK_INDEX.RIGHT_HIP, POSE_LANDMARK_INDEX.LEFT_HIP],
  [POSE_LANDMARK_INDEX.RIGHT_HIP, POSE_LANDMARK_INDEX.RIGHT_KNEE],
  [POSE_LANDMARK_INDEX.RIGHT_KNEE, POSE_LANDMARK_INDEX.RIGHT_ANKLE],
  [POSE_LANDMARK_INDEX.RIGHT_ANKLE, POSE_LANDMARK_INDEX.RIGHT_HEEL],
  [POSE_LANDMARK_INDEX.RIGHT_HEEL, POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX],
  [POSE_LANDMARK_INDEX.LEFT_HIP, POSE_LANDMARK_INDEX.LEFT_KNEE],
  [POSE_LANDMARK_INDEX.LEFT_KNEE, POSE_LANDMARK_INDEX.LEFT_ANKLE],
  [POSE_LANDMARK_INDEX.LEFT_ANKLE, POSE_LANDMARK_INDEX.LEFT_HEEL],
  [POSE_LANDMARK_INDEX.LEFT_HEEL, POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX],
];

function coronalStrokeColor(cls: "neutral" | "varus" | "valgus"): string {
  if (cls === "varus") return "#0ea5e9";
  if (cls === "valgus") return "#f97316";
  return "#0d9488";
}

function sagittalStrokeColor(
  cls: "normal" | "flexion_contracture" | "recurvatum"
): string {
  if (cls === "flexion_contracture") return "#f59e0b";
  if (cls === "recurvatum") return "#e11d48";
  return "#0d9488";
}

function drawAnglePill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  borderColor: string,
  canvasWidth: number,
  canvasHeight: number
): void {
  const pillW = 64;
  const pillH = 26;
  const clampedX = Math.min(canvasWidth - pillW - 6, Math.max(6, x));
  const clampedY = Math.min(canvasHeight - pillH - 6, Math.max(6, y));

  ctx.save();
  ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (typeof ctx.roundRect === "function") {
    ctx.roundRect(clampedX, clampedY, pillW, pillH, 7);
  } else {
    ctx.rect(clampedX, clampedY, pillW, pillH);
  }
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = "#ffffff";
  ctx.font = "700 12px Inter, system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, clampedX + pillW / 2, clampedY + pillH / 2 + 0.5);
  ctx.restore();
}

function formatSignedDeg(deg: number): string {
  return deg > 0 ? `+${deg.toFixed(1)}°` : `${deg.toFixed(1)}°`;
}

export const WebcamPanel: React.FC<WebcamPanelProps> = ({
  patientSex,
  viewPlane,
  strings,
  language,
  faceBlurEnabled = false,
  onCaptureSnapshot,
  onLiveLandmarks,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const latestLandmarksRef = useRef<NormalizedLandmark[] | null>(null);
  const cameraSessionRef = useRef<number>(0);

  const viewPlaneRef = useRef<ViewPlane>(viewPlane);
  const patientSexRef = useRef<PatientSex>(patientSex);
  const faceBlurRef = useRef<boolean>(faceBlurEnabled);
  const stringsRef = useRef<UIStrings>(strings);
  const tiltDegRef = useRef<number | null>(null);
  const lastQualityPushRef = useRef<number>(0);

  const stabilizingRef = useRef<boolean>(false);
  const stabilizeFramesRef = useRef<NormalizedLandmark[][]>([]);
  const stabilizeTimerRef = useRef<number | null>(null);

  const [isActive, setIsActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [delegate, setDelegate] = useState<"GPU" | "CPU" | null>(null);
  const [poseFound, setPoseFound] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<CameraFacingMode>("environment");
  const [isMirrored, setIsMirrored] = useState(false);
  const [videoAspectRatio, setVideoAspectRatio] = useState<number>(4 / 3);
  const [qualityReport, setQualityReport] = useState<CaptureQualityReport | null>(
    null
  );
  const [cameraTiltDeg, setCameraTiltDeg] = useState<number | null>(null);
  const [isStabilizing, setIsStabilizing] = useState(false);
  const [stabilizeProgress, setStabilizeProgress] = useState(0);

  useEffect(() => {
    viewPlaneRef.current = viewPlane;
  }, [viewPlane]);

  useEffect(() => {
    patientSexRef.current = patientSex;
  }, [patientSex]);

  useEffect(() => {
    faceBlurRef.current = faceBlurEnabled;
  }, [faceBlurEnabled]);

  useEffect(() => {
    stringsRef.current = strings;
  }, [strings]);

  const clearStabilizeState = useCallback(() => {
    if (stabilizeTimerRef.current !== null) {
      window.clearTimeout(stabilizeTimerRef.current);
      stabilizeTimerRef.current = null;
    }
    stabilizingRef.current = false;
    stabilizeFramesRef.current = [];
    setIsStabilizing(false);
    setStabilizeProgress(0);
  }, []);

  const stopCamera = useCallback(() => {
    cameraSessionRef.current += 1;
    clearStabilizeState();
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    latestLandmarksRef.current = null;
    lastVideoTimeRef.current = -1;
    tiltDegRef.current = null;
    setIsActive(false);
    setPoseFound(false);
    setQualityReport(null);
    setCameraTiltDeg(null);
    onLiveLandmarks(null, 4 / 3);
  }, [clearStabilizeState, onLiveLandmarks]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  // Optional DeviceOrientationEvent tilt monitor while camera is active.
  useEffect(() => {
    if (!isActive) return;
    if (
      typeof window === "undefined" ||
      typeof window.addEventListener !== "function" ||
      !("DeviceOrientationEvent" in window)
    ) {
      return;
    }

    let lastUpdate = 0;
    const handleOrientation = (event: DeviceOrientationEvent) => {
      const now = performance.now();
      if (now - lastUpdate < 200) return;
      if (
        typeof event.gamma !== "number" ||
        !Number.isFinite(event.gamma) ||
        typeof event.beta !== "number" ||
        !Number.isFinite(event.beta)
      ) {
        return;
      }
      lastUpdate = now;
      const isLandscape = window.innerWidth > window.innerHeight;
      const rawTilt = isLandscape ? event.beta : event.gamma;
      const clampedTilt = Math.max(-45, Math.min(45, Math.round(rawTilt * 10) / 10));
      tiltDegRef.current = clampedTilt;
      setCameraTiltDeg(clampedTilt);
    };

    window.addEventListener("deviceorientation", handleOrientation);
    return () => {
      window.removeEventListener("deviceorientation", handleOrientation);
    };
  }, [isActive]);

  const drawOverlay = useCallback((landmarks: readonly NormalizedLandmark[] | null) => {
    const canvas = canvasRef.current;
    const video = videoRef.current;
    if (!canvas || !video) return;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    if (!landmarks) return;

    const activePlane = viewPlaneRef.current;
    const activeSex = patientSexRef.current;
    const ar = width / height;
    const analysis = analyzeLowerLimbAlignment({
      landmarks,
      viewPlane: activePlane,
      patientSex: activeSex,
      aspectRatio: ar,
    });

    if (activePlane === "anterior") {
      // Dashed mechanical axes (Hip -> Ankle)
      ctx.save();
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      for (const side of ["right", "left"] as const) {
        const leg = analysis.anterior[side].coronal;
        ctx.strokeStyle = coronalStrokeColor(leg.classification);
        ctx.beginPath();
        ctx.moveTo(leg.hip.x * width, leg.hip.y * height);
        ctx.lineTo(leg.ankle.x * width, leg.ankle.y * height);
        ctx.stroke();
      }
      ctx.restore();

      // Solid skeleton lines
      ctx.strokeStyle = "#14b8a6";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      for (const [i, j] of ANTERIOR_CONNECTIONS) {
        const a = landmarks[i];
        const b = landmarks[j];
        ctx.beginPath();
        ctx.moveTo(a.x * width, a.y * height);
        ctx.lineTo(b.x * width, b.y * height);
        ctx.stroke();
      }

      // Color-coded femur/tibia segments
      for (const side of ["right", "left"] as const) {
        const leg = analysis.anterior[side].coronal;
        ctx.strokeStyle = coronalStrokeColor(leg.classification);
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(leg.hip.x * width, leg.hip.y * height);
        ctx.lineTo(leg.knee.x * width, leg.knee.y * height);
        ctx.lineTo(leg.ankle.x * width, leg.ankle.y * height);
        ctx.stroke();

        // Joint circles
        for (const pt of [leg.hip, leg.knee, leg.ankle]) {
          ctx.beginPath();
          ctx.arc(pt.x * width, pt.y * height, 6.2, 0, Math.PI * 2);
          ctx.fillStyle = "#ffffff";
          ctx.fill();
          ctx.lineWidth = 3;
          ctx.strokeStyle = coronalStrokeColor(leg.classification);
          ctx.stroke();
        }

        // Live coronalDeviationDeg label
        const offsetX = side === "right" ? -78 : 16;
        drawAnglePill(
          ctx,
          leg.knee.x * width + offsetX,
          leg.knee.y * height - 13,
          formatSignedDeg(leg.coronalDeviationDeg),
          coronalStrokeColor(leg.classification),
          width,
          height
        );
      }
    } else {
      const sag = analysis.sagittal[analysis.sagittal.primarySide];
      const sagColor = sagittalStrokeColor(sag.classification);

      // Vertical plumb line through ankle
      ctx.save();
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = "rgba(148, 163, 184, 0.85)";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(sag.ankle.x * width, sag.hip.y * height - 20);
      ctx.lineTo(sag.ankle.x * width, sag.heel.y * height + 10);
      ctx.stroke();

      // Mechanical Hip -> Ankle line
      ctx.strokeStyle = sagColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sag.hip.x * width, sag.hip.y * height);
      ctx.lineTo(sag.ankle.x * width, sag.ankle.y * height);
      ctx.stroke();
      ctx.restore();

      // Primary leg Hip-Knee-Ankle
      ctx.strokeStyle = sagColor;
      ctx.lineWidth = 4.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sag.hip.x * width, sag.hip.y * height);
      ctx.lineTo(sag.knee.x * width, sag.knee.y * height);
      ctx.lineTo(sag.ankle.x * width, sag.ankle.y * height);
      ctx.stroke();

      // Foot segment (Heel -> Toe)
      ctx.strokeStyle = "#0f766e";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(sag.heel.x * width, sag.heel.y * height);
      ctx.lineTo(sag.footIndex.x * width, sag.footIndex.y * height);
      ctx.stroke();

      for (const pt of [sag.hip, sag.knee, sag.ankle, sag.heel, sag.footIndex]) {
        ctx.beginPath();
        ctx.arc(pt.x * width, pt.y * height, 5.8, 0, Math.PI * 2);
        ctx.fillStyle = "#ffffff";
        ctx.fill();
        ctx.lineWidth = 2.8;
        ctx.strokeStyle = sagColor;
        ctx.stroke();
      }

      // Live extensionAngleDeg label
      const pillOffsetX = sag.facingDirection > 0 ? 18 : -82;
      drawAnglePill(
        ctx,
        sag.knee.x * width + pillOffsetX,
        sag.knee.y * height - 13,
        formatSignedDeg(sag.extensionAngleDeg),
        sagColor,
        width,
        height
      );
    }

    // Optional live PDPA face privacy mask
    if (faceBlurRef.current) {
      const faceRegion = extractFacePrivacyRegion(landmarks);
      if (faceRegion && faceRegion.visible) {
        const cx = faceRegion.cx * width;
        const cy = faceRegion.cy * height;
        const rx = faceRegion.rx * width;
        const ry = faceRegion.ry * height;

        ctx.save();
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = "rgba(94, 234, 212, 0.8)";
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#99f6e4";
        ctx.font = "600 11px Inter, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(stringsRef.current.btnFaceBlurOn, cx, cy);
        ctx.restore();
      }
    }
  }, []);

  const finalizeCapture = useCallback(
    (landmarks: readonly NormalizedLandmark[]) => {
      const video = videoRef.current;
      if (!video) {
        clearStabilizeState();
        return;
      }
      const snap = document.createElement("canvas");
      snap.width = video.videoWidth || 640;
      snap.height = video.videoHeight || 480;
      const ctx = snap.getContext("2d");
      if (!ctx) {
        clearStabilizeState();
        return;
      }
      // Always capture unmirrored video frame for accurate anatomical L/R alignment.
      ctx.drawImage(video, 0, 0, snap.width, snap.height);
      const dataUrl = snap.toDataURL("image/jpeg", 0.92);
      const ar = snap.width / snap.height;
      stopCamera();
      onCaptureSnapshot({
        imageDataUrl: dataUrl,
        landmarks: landmarks.map((lm) => ({ ...lm })),
        aspectRatio: ar,
      });
    },
    [clearStabilizeState, onCaptureSnapshot, stopCamera]
  );

  const mapPoseError = useCallback(
    (err: PoseServiceError): string => {
      switch (err.code) {
        case "CAMERA_DENIED":
          return strings.errCameraDenied;
        case "CAMERA_UNAVAILABLE":
          return strings.errCameraUnavailable;
        case "NO_POSE_DETECTED":
          return strings.errNoPose;
        case "MODEL_LOAD_FAILED":
          return strings.errModelLoad;
        default:
          return strings.errDetectionFailed;
      }
    },
    [strings]
  );

  const startCamera = useCallback(
    async (requestedFacing?: CameraFacingMode) => {
      const targetFacing = requestedFacing ?? facingMode;
      const sessionId = ++cameraSessionRef.current;
      setErrorText(null);
      setIsLoading(true);
      let acquiredStream: MediaStream | null = null;
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new PoseServiceError(
            "CAMERA_UNAVAILABLE",
            strings.errCameraUnavailable
          );
        }

        const stream = await navigator.mediaDevices
          .getUserMedia(buildCameraConstraints(targetFacing))
          .catch((err) => {
            throw mapCameraError(err);
          });
        acquiredStream = stream;

        if (sessionId !== cameraSessionRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;

        const { instance, delegate: activeDelegate } = await getPoseLandmarker(
          "VIDEO"
        );
        if (sessionId !== cameraSessionRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          if (streamRef.current === stream) {
            streamRef.current = null;
          }
          return;
        }

        setDelegate(activeDelegate);

        const video = videoRef.current;
        if (!video) {
          stream.getTracks().forEach((t) => t.stop());
          if (streamRef.current === stream) {
            streamRef.current = null;
          }
          setIsLoading(false);
          return;
        }

        video.srcObject = stream;
        await video.play();
        if (sessionId !== cameraSessionRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          if (streamRef.current === stream) {
            streamRef.current = null;
          }
          return;
        }

        if (video.videoWidth > 0 && video.videoHeight > 0) {
          setVideoAspectRatio(video.videoWidth / video.videoHeight);
        }
        setIsActive(true);
        setIsLoading(false);

        const loop = () => {
          const currentVideo = videoRef.current;
          if (!currentVideo || !streamRef.current || sessionId !== cameraSessionRef.current) {
            return;
          }

          if (currentVideo.videoWidth > 0 && currentVideo.videoHeight > 0) {
            const nextAr = currentVideo.videoWidth / currentVideo.videoHeight;
            setVideoAspectRatio((prev) =>
              Math.abs(prev - nextAr) > 0.01 ? nextAr : prev
            );
          }

          if (
            currentVideo.readyState >= 2 &&
            currentVideo.currentTime !== lastVideoTimeRef.current
          ) {
            lastVideoTimeRef.current = currentVideo.currentTime;
            const nowMs = performance.now();
            const summary = detectPoseFromVideoFrame(
              instance,
              currentVideo,
              nowMs,
              activeDelegate
            );
            const ar =
              currentVideo.videoWidth && currentVideo.videoHeight
                ? currentVideo.videoWidth / currentVideo.videoHeight
                : 4 / 3;

            if (summary) {
              latestLandmarksRef.current = summary.landmarks;
              setPoseFound(true);
              drawOverlay(summary.landmarks);
              onLiveLandmarks(summary.landmarks, ar);

              if (nowMs - lastQualityPushRef.current >= QUALITY_UPDATE_INTERVAL_MS) {
                lastQualityPushRef.current = nowMs;
                setQualityReport(
                  evaluateCaptureQuality({
                    landmarks: summary.landmarks,
                    viewPlane: viewPlaneRef.current,
                    aspectRatio: ar,
                    cameraTiltDeg: tiltDegRef.current,
                  })
                );
              }

              if (stabilizingRef.current) {
                stabilizeFramesRef.current.push(
                  summary.landmarks.map((lm) => ({ ...lm }))
                );
                const count = stabilizeFramesRef.current.length;
                setStabilizeProgress(count);
                if (count >= STABILIZE_TARGET_FRAMES) {
                  const collected = stabilizeFramesRef.current;
                  clearStabilizeState();
                  const median = computeMedianLandmarks(collected);
                  finalizeCapture(median);
                  return;
                }
              }
            } else {
              latestLandmarksRef.current = null;
              setPoseFound(false);
              setQualityReport(null);
              drawOverlay(null);
            }
          }

          rafRef.current = requestAnimationFrame(loop);
        };
        rafRef.current = requestAnimationFrame(loop);
      } catch (err) {
        if (acquiredStream) {
          acquiredStream.getTracks().forEach((t) => t.stop());
          if (streamRef.current === acquiredStream) {
            streamRef.current = null;
          }
        }
        if (sessionId !== cameraSessionRef.current) return;
        stopCamera();
        setIsLoading(false);
        if (err instanceof PoseServiceError) {
          setErrorText(mapPoseError(err));
        } else {
          setErrorText(strings.errCameraUnavailable);
        }
      }
    },
    [
      clearStabilizeState,
      drawOverlay,
      facingMode,
      finalizeCapture,
      mapPoseError,
      onLiveLandmarks,
      stopCamera,
      strings.errCameraUnavailable,
    ]
  );

  const handleSwitchCamera = useCallback(() => {
    const nextFacing: CameraFacingMode =
      facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextFacing);
    setIsMirrored(nextFacing === "user");
    if (isActive) {
      stopCamera();
      void startCamera(nextFacing);
    }
  }, [facingMode, isActive, startCamera, stopCamera]);

  const handleStabilizedCapture = useCallback(() => {
    const lms = latestLandmarksRef.current;
    if (!videoRef.current || !lms) {
      setErrorText(strings.errNoPose);
      return;
    }
    clearStabilizeState();
    stabilizingRef.current = true;
    stabilizeFramesRef.current = [lms.map((lm) => ({ ...lm }))];
    setIsStabilizing(true);
    setStabilizeProgress(1);

    stabilizeTimerRef.current = window.setTimeout(() => {
      if (!stabilizingRef.current) return;
      const collected = stabilizeFramesRef.current;
      clearStabilizeState();
      if (collected.length > 0) {
        finalizeCapture(computeMedianLandmarks(collected));
      } else {
        setErrorText(strings.errNoPose);
      }
    }, STABILIZE_TIMEOUT_MS);
  }, [clearStabilizeState, finalizeCapture, strings.errNoPose]);

  const handleInstantCapture = useCallback(() => {
    const lms = latestLandmarksRef.current;
    if (!videoRef.current || !lms) {
      setErrorText(strings.errNoPose);
      return;
    }
    finalizeCapture(lms);
  }, [finalizeCapture, strings.errNoPose]);

  const activeLang: AppLanguage =
    language ?? (/[\u0E00-\u0E7F]/.test(strings.qualityGood) ? "th" : "en");

  const qualityBadgeClasses =
    qualityReport?.status === "good"
      ? "bg-emerald-950/85 text-emerald-200 border-emerald-500/60"
      : qualityReport?.status === "fair"
        ? "bg-amber-950/85 text-amber-200 border-amber-500/60"
        : "bg-rose-950/85 text-rose-200 border-rose-500/60";

  const qualityText =
    qualityReport?.status === "good"
      ? strings.qualityGood
      : qualityReport?.status === "fair"
        ? strings.qualityFair
        : strings.qualityPoor;

  const qualityWarnings =
    qualityReport && qualityReport.status !== "good"
      ? activeLang === "th"
        ? qualityReport.warnings_th
        : qualityReport.warnings_en
      : [];

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-700">
        <div
          className={`relative mx-auto w-full ${isActive ? "max-w-full" : "aspect-[4/3]"}`}
          style={isActive ? { aspectRatio: String(videoAspectRatio) } : undefined}
        >
          {/* Visual mirror wrapper keeps raw landmarks and snapshot unmirrored */}
          <div
            className={`relative h-full w-full ${isActive ? "block" : "hidden"} ${
              isMirrored ? "-scale-x-100" : ""
            }`}
          >
            <video
              ref={videoRef}
              playsInline
              muted
              className="block h-full w-full object-contain"
            />
            <canvas
              ref={canvasRef}
              className="pointer-events-none absolute inset-0 h-full w-full object-contain"
            />
          </div>

          {!isActive && (
            <div className="flex h-full w-full flex-col items-center justify-center gap-3 p-6 text-center text-slate-200">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-500/20 text-teal-300">
                {isLoading ? (
                  <Loader2 className="h-7 w-7 animate-spin" />
                ) : (
                  <Camera className="h-7 w-7" />
                )}
              </div>
              <h3 className="text-base font-semibold text-white">
                {isLoading ? strings.detectingPose : strings.webcamIdleTitle}
              </h3>
              <p className="max-w-sm text-sm text-slate-300">
                {strings.webcamIdleBody}
              </p>
              <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  id="btn-webcam-start"
                  onClick={() => void startCamera()}
                  disabled={isLoading}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-500 disabled:opacity-60"
                >
                  <Camera className="h-4 w-4" />
                  {strings.webcamStart}
                </button>
                <button
                  type="button"
                  id="btn-webcam-switch-camera"
                  onClick={handleSwitchCamera}
                  disabled={isLoading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800/90 px-3.5 py-2.5 text-xs font-semibold text-slate-100 transition hover:bg-slate-700 disabled:opacity-60"
                >
                  <SwitchCamera className="h-4 w-4" />
                  {facingMode === "environment"
                    ? strings.webcamCameraRear
                    : strings.webcamCameraFront}
                </button>
              </div>
            </div>
          )}

          {isActive && (
            <div className="pointer-events-none absolute left-3 right-3 top-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/80 px-2.5 py-1 text-xs font-semibold text-emerald-300 backdrop-blur">
                  <CircleDot className="h-3.5 w-3.5" />
                  {poseFound ? strings.webcamTrackingBadge : strings.webcamNoPose}
                </span>
                {qualityReport && (
                  <span
                    data-testid="capture-quality-hud"
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold backdrop-blur tabular-nums-clinical ${qualityBadgeClasses}`}
                  >
                    {`${strings.qualityLabel}: ${qualityText} (${qualityReport.scorePct}%)`}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {cameraTiltDeg !== null && (
                  <span
                    className={`rounded-full px-2.5 py-1 text-[11px] font-semibold backdrop-blur tabular-nums-clinical ${
                      Math.abs(cameraTiltDeg) <= 3
                        ? "bg-emerald-950/80 text-emerald-200"
                        : "bg-amber-950/85 text-amber-200"
                    }`}
                  >
                    {`${strings.cameraLevelLabel}: ${Math.abs(cameraTiltDeg).toFixed(1)}°`}
                  </span>
                )}
                {delegate && (
                  <span className="rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur">
                    {`${strings.webcamDelegateBadge}: ${delegate}`}
                  </span>
                )}
              </div>
            </div>
          )}

          {isActive && isStabilizing && (
            <div className="pointer-events-none absolute inset-x-3 bottom-3 flex flex-col gap-1 rounded-lg border border-teal-400/60 bg-slate-950/85 px-3 py-2 text-xs font-semibold text-teal-100 backdrop-blur">
              <div className="flex items-center justify-between">
                <span>{strings.webcamStabilizing}</span>
                <span className="tabular-nums-clinical">
                  {`${stabilizeProgress}/${STABILIZE_TARGET_FRAMES}`}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-teal-400 transition-all duration-100"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round((stabilizeProgress / STABILIZE_TARGET_FRAMES) * 100)
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {isActive && qualityWarnings.length > 0 && (
        <div
          role="status"
          className="rounded-xl border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200"
        >
          {qualityWarnings[0]}
        </div>
      )}

      {isActive && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="btn-webcam-capture"
            onClick={handleStabilizedCapture}
            disabled={!poseFound || isStabilizing}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isStabilizing ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Camera className="h-4 w-4" />
            )}
            {isStabilizing
              ? `${strings.webcamStabilizing} (${stabilizeProgress}/${STABILIZE_TARGET_FRAMES})`
              : strings.webcamStabilizedCapture}
          </button>
          <button
            type="button"
            id="btn-webcam-capture-instant"
            onClick={handleInstantCapture}
            disabled={!poseFound || isStabilizing}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-300 bg-teal-50 px-3 py-2.5 text-xs font-semibold text-teal-800 transition hover:bg-teal-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-teal-700/70 dark:bg-teal-950/40 dark:text-teal-200 dark:hover:bg-teal-900/50"
          >
            <Camera className="h-3.5 w-3.5" />
            {strings.webcamInstantCapture}
          </button>
          <button
            type="button"
            id="btn-webcam-switch-camera"
            onClick={handleSwitchCamera}
            disabled={isStabilizing}
            title={strings.webcamSwitchCamera}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <SwitchCamera className="h-3.5 w-3.5" />
            {facingMode === "environment"
              ? strings.webcamCameraRear
              : strings.webcamCameraFront}
          </button>
          <button
            type="button"
            id="btn-webcam-mirror"
            aria-pressed={isMirrored}
            onClick={() => setIsMirrored((v) => !v)}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2.5 text-xs font-semibold transition ${
              isMirrored
                ? "border-teal-500 bg-teal-50 text-teal-800 dark:border-teal-500 dark:bg-teal-900/40 dark:text-teal-200"
                : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            }`}
          >
            <FlipHorizontal2 className="h-3.5 w-3.5" />
            {isMirrored ? strings.webcamMirrorOn : strings.webcamMirrorOff}
          </button>
          <button
            type="button"
            id="btn-webcam-stop"
            onClick={stopCamera}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <CameraOff className="h-4 w-4" />
            {strings.webcamStop}
          </button>
        </div>
      )}

      {errorText && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorText}</span>
        </div>
      )}
    </div>
  );
};
