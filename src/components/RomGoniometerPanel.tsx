import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Loader2,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
  SwitchCamera,
  Upload,
} from "lucide-react";
import type { NormalizedLandmark, Point2D } from "../biomechanics/kneeAlignment";
import {
  computeKneeFlexionRom,
  createRomTrackerState,
  generateSimulatedRomLandmarks,
  updateRomTracker,
  type KneeRomFrameMetrics,
  type KneeRomTrackerState,
  type RomClassification,
} from "../biomechanics/kneeRom";
import {
  PoseServiceError,
  buildCameraConstraints,
  detectPoseFromImage,
  detectPoseFromVideoFrame,
  getPoseLandmarker,
  mapCameraError,
  type CameraFacingMode,
} from "../mediapipe/poseService";
import type { AppLanguage, UIStrings } from "../i18n/translations";

export interface RomGoniometerPanelProps {
  language: AppLanguage;
  strings: UIStrings;
  recordedAromDeg: number | null;
  recordedPromDeg: number | null;
  onRecordRom: (payload: {
    aromFlexDeg?: number;
    promFlexDeg?: number;
    extensionLagDeg?: number;
  }) => void;
}

type RomInputMode = "sim" | "upload" | "webcam";

const SIM_ASPECT_RATIO = 4 / 3;
const STAGE_HEIGHT = 300;

const ROM_PRESETS: ReadonlyArray<{ label: string; deg: number; isLag?: boolean }> = [
  { label: "0°", deg: 0 },
  { label: "12° Lag", deg: 12, isLag: true },
  { label: "85°", deg: 85 },
  { label: "115°", deg: 115 },
  { label: "132°", deg: 132 },
];

function romBenchmarkLabel(cls: RomClassification, strings: UIStrings): string {
  switch (cls) {
    case "severely_limited":
      return strings.romBenchSevere;
    case "functional_minimal":
      return strings.romBenchMinimal;
    case "good_functional":
      return strings.romBenchGood;
    case "full":
      return strings.romBenchFull;
  }
}

function romBenchmarkClasses(cls: RomClassification): string {
  switch (cls) {
    case "severely_limited":
      return "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700/70 dark:bg-rose-950/50 dark:text-rose-200";
    case "functional_minimal":
      return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200";
    case "good_functional":
      return "border-teal-300 bg-teal-50 text-teal-800 dark:border-teal-700/70 dark:bg-teal-950/50 dark:text-teal-200";
    case "full":
      return "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200";
  }
}

function buildFlexionArcPath(
  hip: Point2D,
  knee: Point2D,
  ankle: Point2D,
  radius: number
): string {
  const dxExt = knee.x - hip.x;
  const dyExt = knee.y - hip.y;
  const lenExt = Math.hypot(dxExt, dyExt);

  const dxTib = ankle.x - knee.x;
  const dyTib = ankle.y - knee.y;
  const lenTib = Math.hypot(dxTib, dyTib);

  if (lenExt < 1e-4 || lenTib < 1e-4) return "";

  const startAngle = Math.atan2(dyExt, dxExt);
  const endAngle = Math.atan2(dyTib, dxTib);
  let delta = endAngle - startAngle;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;

  if (Math.abs(delta) < 0.015) return "";

  const x1 = knee.x + radius * Math.cos(startAngle);
  const y1 = knee.y + radius * Math.sin(startAngle);
  const x2 = knee.x + radius * Math.cos(startAngle + delta);
  const y2 = knee.y + radius * Math.sin(startAngle + delta);
  const sweepFlag = delta >= 0 ? 1 : 0;
  const largeArc = Math.abs(delta) > Math.PI ? 1 : 0;

  return `M ${knee.x.toFixed(1)} ${knee.y.toFixed(1)} L ${x1.toFixed(1)} ${y1.toFixed(1)} A ${radius.toFixed(1)} ${radius.toFixed(1)} 0 ${largeArc} ${sweepFlag} ${x2.toFixed(1)} ${y2.toFixed(1)} Z`;
}

function buildSparklinePoints(
  values: readonly number[],
  width: number,
  height: number,
  maxVal = 145
): string {
  if (values.length === 0) return "";
  if (values.length === 1) {
    const y = height - (Math.min(maxVal, Math.max(0, values[0])) / maxVal) * height;
    return `0,${y.toFixed(1)} ${width},${y.toFixed(1)}`;
  }
  return values
    .map((val, idx) => {
      const x = (idx / (values.length - 1)) * width;
      const y = height - (Math.min(maxVal, Math.max(0, val)) / maxVal) * height;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");
}

function mapPoseErrorText(err: unknown, strings: UIStrings): string {
  if (err instanceof PoseServiceError) {
    switch (err.code) {
      case "MODEL_LOAD_FAILED":
        return strings.errModelLoad;
      case "CAMERA_DENIED":
        return strings.errCameraDenied;
      case "CAMERA_UNAVAILABLE":
        return strings.errCameraUnavailable;
      case "NO_POSE_DETECTED":
        return strings.errNoPose;
      case "DETECTION_FAILED":
        return strings.errDetectionFailed;
    }
  }
  return strings.errDetectionFailed;
}

export const RomGoniometerPanel: React.FC<RomGoniometerPanelProps> = ({
  strings,
  recordedAromDeg,
  recordedPromDeg,
  onRecordRom,
}) => {
  const initialFlexion = 115;
  const initialLandmarks = useMemo(
    () => generateSimulatedRomLandmarks(initialFlexion, SIM_ASPECT_RATIO),
    []
  );
  const initialFrame = useMemo(
    () =>
      computeKneeFlexionRom(initialLandmarks, {
        side: "auto",
        aspectRatio: SIM_ASPECT_RATIO,
      }),
    [initialLandmarks]
  );

  const [mode, setMode] = useState<RomInputMode>("sim");
  const [simFlexionDeg, setSimFlexionDeg] = useState<number>(initialFlexion);
  const [landmarks, setLandmarks] = useState<NormalizedLandmark[] | null>(
    initialLandmarks
  );
  const [frameMetrics, setFrameMetrics] = useState<KneeRomFrameMetrics | null>(
    initialFrame
  );
  const [tracker, setTracker] = useState<KneeRomTrackerState>(() =>
    updateRomTracker(createRomTrackerState("auto"), initialFrame)
  );
  const [aspectRatio, setAspectRatio] = useState<number>(SIM_ASPECT_RATIO);

  // Upload state
  const [uploadUrl, setUploadUrl] = useState<string | null>(null);
  const [isDetecting, setIsDetecting] = useState(false);
  const [lowVisibility, setLowVisibility] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const uploadUrlRef = useRef<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Webcam state
  const [facingMode, setFacingMode] = useState<CameraFacingMode>("environment");
  const [webcamActive, setWebcamActive] = useState(false);
  const [webcamLoading, setWebcamLoading] = useState(false);
  const [webcamPoseFound, setWebcamPoseFound] = useState(false);
  const [delegate, setDelegate] = useState<"GPU" | "CPU" | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const mountedRef = useRef(true);
  const webcamRunIdRef = useRef(0);

  // Record confirmation
  const [lastRecordedKind, setLastRecordedKind] = useState<"arom" | "prom" | null>(
    null
  );

  const cancelRaf = useCallback(() => {
    if (
      rafRef.current !== null &&
      typeof cancelAnimationFrame === "function"
    ) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  const stopWebcam = useCallback(() => {
    webcamRunIdRef.current += 1;
    cancelRaf();
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore track stop failures during teardown.
        }
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    lastVideoTimeRef.current = -1;
    if (mountedRef.current) {
      setWebcamActive(false);
      setWebcamLoading(false);
      setWebcamPoseFound(false);
    }
  }, [cancelRaf]);

  const revokeUploadUrl = useCallback(() => {
    if (uploadUrlRef.current) {
      if (
        uploadUrlRef.current.startsWith("blob:") &&
        typeof URL !== "undefined" &&
        typeof URL.revokeObjectURL === "function"
      ) {
        URL.revokeObjectURL(uploadUrlRef.current);
      }
      uploadUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopWebcam();
      revokeUploadUrl();
    };
  }, [stopWebcam, revokeUploadUrl]);

  const applySimFlexion = useCallback((targetDeg: number) => {
    const clamped = Math.min(140, Math.max(0, Math.round(targetDeg)));
    const nextLandmarks = generateSimulatedRomLandmarks(clamped, SIM_ASPECT_RATIO);
    const nextFrame = computeKneeFlexionRom(nextLandmarks, {
      side: "auto",
      aspectRatio: SIM_ASPECT_RATIO,
    });
    setSimFlexionDeg(clamped);
    setAspectRatio(SIM_ASPECT_RATIO);
    setLandmarks(nextLandmarks);
    setFrameMetrics(nextFrame);
    setLowVisibility(false);
    setErrorText(null);
    setTracker((prev) => updateRomTracker(prev, nextFrame));
  }, []);

  const handleModeChange = useCallback(
    (nextMode: RomInputMode) => {
      if (nextMode === mode) return;
      stopWebcam();
      setErrorText(null);
      setLowVisibility(false);
      setMode(nextMode);
      if (nextMode === "sim") {
        const nextLandmarks = generateSimulatedRomLandmarks(
          simFlexionDeg,
          SIM_ASPECT_RATIO
        );
        const nextFrame = computeKneeFlexionRom(nextLandmarks, {
          side: "auto",
          aspectRatio: SIM_ASPECT_RATIO,
        });
        setAspectRatio(SIM_ASPECT_RATIO);
        setLandmarks(nextLandmarks);
        setFrameMetrics(nextFrame);
        setTracker(updateRomTracker(createRomTrackerState("auto"), nextFrame));
      } else if (nextMode === "upload") {
        setLandmarks(null);
        setFrameMetrics(null);
        setTracker(createRomTrackerState("auto"));
      } else {
        setLandmarks(null);
        setFrameMetrics(null);
        setTracker(createRomTrackerState("auto"));
      }
    },
    [mode, simFlexionDeg, stopWebcam]
  );

  const handleResetPeak = useCallback(() => {
    setLastRecordedKind(null);
    if (frameMetrics) {
      setTracker(updateRomTracker(createRomTrackerState("auto"), frameMetrics));
    } else {
      setTracker(createRomTrackerState("auto"));
    }
  }, [frameMetrics]);

  const handleUploadFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return;
      setErrorText(null);
      setLowVisibility(false);
      setIsDetecting(true);
      revokeUploadUrl();

      let nextUrl = "";
      try {
        if (
          typeof URL !== "undefined" &&
          typeof URL.createObjectURL === "function"
        ) {
          nextUrl = URL.createObjectURL(file);
        } else if (typeof FileReader !== "undefined") {
          nextUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(String(reader.result ?? ""));
            reader.onerror = () => reject(new Error("FileReader failed"));
            reader.readAsDataURL(file);
          });
        } else {
          throw new PoseServiceError("DETECTION_FAILED", "Image preview unavailable.");
        }

        uploadUrlRef.current = nextUrl;
        setUploadUrl(nextUrl);

        const img = new Image();
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Image load failed"));
          img.src = nextUrl;
        });

        const imgAspect =
          img.naturalWidth > 0 && img.naturalHeight > 0
            ? img.naturalWidth / img.naturalHeight
            : SIM_ASPECT_RATIO;

        const summary = await detectPoseFromImage(img);
        if (!mountedRef.current) return;

        const metrics = computeKneeFlexionRom(summary.landmarks, {
          side: "auto",
          aspectRatio: imgAspect,
        });
        setAspectRatio(imgAspect);
        setLandmarks(summary.landmarks);
        setFrameMetrics(metrics);
        setLowVisibility(!summary.lowerBodyVisible);
        setTracker(updateRomTracker(createRomTrackerState("auto"), metrics));
      } catch (err) {
        if (!mountedRef.current) return;
        setLandmarks(null);
        setFrameMetrics(null);
        setErrorText(mapPoseErrorText(err, strings));
      } finally {
        if (mountedRef.current) {
          setIsDetecting(false);
        }
      }
    },
    [revokeUploadUrl, strings]
  );

  const startWebcam = useCallback(
    async (requestedFacing: CameraFacingMode = facingMode) => {
      stopWebcam();
      const runId = webcamRunIdRef.current;
      setErrorText(null);
      setLowVisibility(false);

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        setErrorText(strings.errCameraUnavailable);
        return;
      }

      setWebcamLoading(true);
      let localStream: MediaStream | null = null;
      try {
        localStream = await navigator.mediaDevices.getUserMedia(
          buildCameraConstraints(requestedFacing)
        );

        if (!mountedRef.current || webcamRunIdRef.current !== runId) {
          for (const track of localStream.getTracks()) {
            track.stop();
          }
          return;
        }

        streamRef.current = localStream;

        const { instance, delegate: activeDelegate } = await getPoseLandmarker(
          "VIDEO"
        );

        if (!mountedRef.current || webcamRunIdRef.current !== runId) {
          for (const track of localStream.getTracks()) {
            track.stop();
          }
          if (streamRef.current === localStream) {
            streamRef.current = null;
          }
          return;
        }

        setDelegate(activeDelegate);
        setWebcamActive(true);
        setWebcamLoading(false);

        const video = videoRef.current;
        if (video) {
          video.srcObject = localStream;
          await video.play().catch(() => {
            // Autoplay fallback ignored.
          });
        }

        const tick = () => {
          if (!mountedRef.current || webcamRunIdRef.current !== runId) return;
          const el = videoRef.current;
          if (el && el.readyState >= 2 && el.currentTime !== lastVideoTimeRef.current) {
            lastVideoTimeRef.current = el.currentTime;
            const nowMs =
              typeof performance !== "undefined" ? performance.now() : Date.now();
            const detected = detectPoseFromVideoFrame(
              instance,
              el,
              nowMs,
              activeDelegate
            );
            if (detected) {
              const videoAspect =
                el.videoWidth > 0 && el.videoHeight > 0
                  ? el.videoWidth / el.videoHeight
                  : SIM_ASPECT_RATIO;
              const metrics = computeKneeFlexionRom(detected.landmarks, {
                side: "auto",
                aspectRatio: videoAspect,
              });
              setAspectRatio(videoAspect);
              setLandmarks(detected.landmarks);
              setFrameMetrics(metrics);
              setWebcamPoseFound(true);
              setLowVisibility(!detected.lowerBodyVisible);
              setTracker((prev) => updateRomTracker(prev, metrics));
            } else {
              setWebcamPoseFound(false);
            }
          }
          if (typeof requestAnimationFrame === "function") {
            rafRef.current = requestAnimationFrame(tick);
          }
        };

        if (typeof requestAnimationFrame === "function") {
          rafRef.current = requestAnimationFrame(tick);
        }
      } catch (err) {
        if (localStream) {
          for (const track of localStream.getTracks()) {
            try {
              track.stop();
            } catch {
              // Ignore track stop errors during failure cleanup.
            }
          }
          if (streamRef.current === localStream) {
            streamRef.current = null;
          }
        }
        if (!mountedRef.current || webcamRunIdRef.current !== runId) return;
        stopWebcam();
        setErrorText(mapPoseErrorText(mapCameraError(err), strings));
      }
    },
    [facingMode, stopWebcam, strings]
  );

  const handleSwitchCamera = useCallback(() => {
    const nextFacing: CameraFacingMode =
      facingMode === "environment" ? "user" : "environment";
    setFacingMode(nextFacing);
    if (webcamActive || webcamLoading) {
      void startWebcam(nextFacing);
    }
  }, [facingMode, startWebcam, webcamActive, webcamLoading]);

  const handleRecord = useCallback(
    (kind: "arom" | "prom") => {
      if (tracker.sampleCount === 0) return;
      const lagDeg =
        tracker.minFlexionDeg > 5 && tracker.minFlexionDeg < 45
          ? tracker.minFlexionDeg
          : 0;
      setLastRecordedKind(kind);
      if (kind === "arom") {
        onRecordRom({
          aromFlexDeg: tracker.peakFlexionDeg,
          extensionLagDeg: lagDeg,
        });
      } else {
        onRecordRom({
          promFlexDeg: tracker.peakFlexionDeg,
          extensionLagDeg: lagDeg,
        });
      }
    },
    [onRecordRom, tracker]
  );

  const stageWidth = Math.round(STAGE_HEIGHT * aspectRatio);
  const toStage = (p: Point2D): Point2D => ({
    x: p.x * stageWidth,
    y: p.y * STAGE_HEIGHT,
  });

  const hipPt = frameMetrics ? toStage(frameMetrics.hip) : null;
  const kneePt = frameMetrics ? toStage(frameMetrics.knee) : null;
  const anklePt = frameMetrics ? toStage(frameMetrics.ankle) : null;

  const extRayEnd =
    hipPt && kneePt
      ? (() => {
          const dx = kneePt.x - hipPt.x;
          const dy = kneePt.y - hipPt.y;
          const len = Math.hypot(dx, dy) || 1;
          const extLen = 78;
          return {
            x: kneePt.x + (dx / len) * extLen,
            y: kneePt.y + (dy / len) * extLen,
          };
        })()
      : null;

  const arcPath =
    hipPt && kneePt && anklePt
      ? buildFlexionArcPath(hipPt, kneePt, anklePt, 44)
      : "";

  const isExtensionLag =
    frameMetrics?.extensionLagFlag ??
    (tracker.sampleCount > 0 &&
      tracker.minFlexionDeg > 5 &&
      tracker.minFlexionDeg < 45);

  const arcColor = isExtensionLag
    ? "#f59e0b"
    : frameMetrics?.classification === "severely_limited"
      ? "#f43f5e"
      : "#0d9488";

  const sparklinePoints = useMemo(
    () => buildSparklinePoints(tracker.history, 280, 56, 145),
    [tracker.history]
  );

  const hasFoot =
    landmarks &&
    landmarks[frameMetrics?.side === "left" ? 29 : 30] &&
    landmarks[frameMetrics?.side === "left" ? 31 : 32];
  const heelPt =
    hasFoot && landmarks
      ? toStage(landmarks[frameMetrics?.side === "left" ? 29 : 30])
      : null;
  const toePt =
    hasFoot && landmarks
      ? toStage(landmarks[frameMetrics?.side === "left" ? 31 : 32])
      : null;

  const nosePt =
    landmarks && (landmarks[0]?.visibility ?? 0) > 0.35
      ? toStage(landmarks[0])
      : null;
  const shoulderIdx = frameMetrics?.side === "left" ? 11 : 12;
  const shoulderPt =
    landmarks && (landmarks[shoulderIdx]?.visibility ?? 0) > 0.35
      ? toStage(landmarks[shoulderIdx])
      : null;

  return (
    <section className="clinical-card p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100">
            <Ruler className="h-5 w-5 text-teal-600 dark:text-teal-400" />
            {strings.romTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {strings.romSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
          {(
            [
              { id: "sim", label: strings.romModeSim, icon: SlidersHorizontal },
              { id: "upload", label: strings.romModeUpload, icon: Upload },
              { id: "webcam", label: strings.romModeWebcam, icon: Camera },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                id={`btn-rom-mode-${item.id}`}
                onClick={() => handleModeChange(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? "bg-teal-600 text-white shadow-sm dark:bg-teal-500 dark:text-slate-950"
                    : "text-slate-700 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-slate-700/70"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        {/* Visualization stage */}
        <div className="lg:col-span-7">
          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-950 dark:border-slate-700">
            {mode === "upload" && uploadUrl ? (
              <img
                src={uploadUrl}
                alt={strings.romModeUpload}
                className="block max-h-[380px] w-full object-contain"
              />
            ) : null}

            {mode === "webcam" ? (
              <video
                ref={videoRef}
                muted
                playsInline
                className={`block max-h-[380px] w-full object-contain ${
                  webcamActive ? "opacity-100" : "opacity-0"
                }`}
              />
            ) : null}

            {/* SVG Goniometer Overlay / Standalone Canvas */}
            <svg
              viewBox={`0 0 ${stageWidth} ${STAGE_HEIGHT}`}
              className={
                mode === "sim"
                  ? "block h-auto w-full bg-slate-900"
                  : "pointer-events-none absolute inset-0 h-full w-full"
              }
              role="img"
              aria-label={strings.romTitle}
            >
              {mode === "sim" && (
                <defs>
                  <pattern
                    id="rom-grid"
                    width="24"
                    height="24"
                    patternUnits="userSpaceOnUse"
                  >
                    <path
                      d="M 24 0 L 0 0 0 24"
                      fill="none"
                      stroke="rgba(148,163,184,0.12)"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>
              )}
              {mode === "sim" && (
                <>
                  <rect width={stageWidth} height={STAGE_HEIGHT} fill="url(#rom-grid)" />
                  <line
                    x1="0"
                    y1={STAGE_HEIGHT * 0.85}
                    x2={stageWidth}
                    y2={STAGE_HEIGHT * 0.85}
                    stroke="rgba(148,163,184,0.22)"
                    strokeWidth="1"
                    strokeDasharray="4 4"
                  />
                </>
              )}

              {/* Subtle protractor circle centered on knee */}
              {kneePt && (
                <circle
                  cx={kneePt.x}
                  cy={kneePt.y}
                  r="44"
                  fill="none"
                  stroke="rgba(226,232,240,0.22)"
                  strokeWidth="1"
                  strokeDasharray="2 3"
                />
              )}

              {/* Horizontal knee-level reference line */}
              {kneePt && (
                <line
                  x1={Math.max(8, kneePt.x - 62)}
                  y1={kneePt.y}
                  x2={Math.min(stageWidth - 8, kneePt.x + 62)}
                  y2={kneePt.y}
                  stroke="rgba(148,163,184,0.35)"
                  strokeWidth="1"
                  strokeDasharray="3 4"
                />
              )}

              {/* Dashed thigh extension reference line */}
              {kneePt && extRayEnd && (
                <line
                  x1={kneePt.x}
                  y1={kneePt.y}
                  x2={extRayEnd.x}
                  y2={extRayEnd.y}
                  stroke="#94a3b8"
                  strokeWidth="2"
                  strokeDasharray="5 4"
                />
              )}

              {/* Filled angle arc */}
              {arcPath && (
                <path
                  d={arcPath}
                  fill={arcColor}
                  fillOpacity="0.28"
                  stroke={arcColor}
                  strokeWidth="2"
                />
              )}

              {/* Torso & head context for simulated sagittal profile */}
              {mode === "sim" && hipPt && shoulderPt && (
                <line
                  x1={hipPt.x}
                  y1={hipPt.y}
                  x2={shoulderPt.x}
                  y2={shoulderPt.y}
                  stroke="rgba(148,163,184,0.65)"
                  strokeWidth="4"
                  strokeLinecap="round"
                />
              )}
              {mode === "sim" && nosePt && (
                <circle
                  cx={nosePt.x}
                  cy={nosePt.y}
                  r="10"
                  fill="rgba(30,41,59,0.9)"
                  stroke="rgba(148,163,184,0.65)"
                  strokeWidth="2"
                />
              )}

              {/* Hip -> Knee -> Ankle limbs */}
              {hipPt && kneePt && anklePt && (
                <>
                  <line
                    x1={hipPt.x}
                    y1={hipPt.y}
                    x2={kneePt.x}
                    y2={kneePt.y}
                    stroke="#2dd4bf"
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                  <line
                    x1={kneePt.x}
                    y1={kneePt.y}
                    x2={anklePt.x}
                    y2={anklePt.y}
                    stroke={arcColor === "#f59e0b" ? "#fbbf24" : "#14b8a6"}
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                  {heelPt && toePt && (
                    <>
                      <line
                        x1={anklePt.x}
                        y1={anklePt.y}
                        x2={heelPt.x}
                        y2={heelPt.y}
                        stroke="#99f6e4"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                      <line
                        x1={heelPt.x}
                        y1={heelPt.y}
                        x2={toePt.x}
                        y2={toePt.y}
                        stroke="#99f6e4"
                        strokeWidth="4"
                        strokeLinecap="round"
                      />
                    </>
                  )}
                  {/* Joint nodes */}
                  <circle cx={hipPt.x} cy={hipPt.y} r="7" fill="#0f766e" stroke="#f8fafc" strokeWidth="2" />
                  <circle cx={kneePt.x} cy={kneePt.y} r="8" fill={arcColor} stroke="#f8fafc" strokeWidth="2.5" />
                  <circle cx={anklePt.x} cy={anklePt.y} r="6.5" fill="#0f766e" stroke="#f8fafc" strokeWidth="2" />

                  {/* Live degree readout near knee */}
                  <g
                    transform={`translate(${Math.min(
                      stageWidth - 78,
                      kneePt.x + 16
                    )}, ${Math.max(24, kneePt.y - 16)})`}
                  >
                    <rect
                      x="0"
                      y="-18"
                      width="66"
                      height="24"
                      rx="6"
                      fill="rgba(15,23,42,0.86)"
                      stroke={arcColor}
                      strokeWidth="1.2"
                    />
                    <text
                      x="33"
                      y="-2"
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize="12"
                      fontWeight="700"
                    >
                      {`${frameMetrics?.flexionDeg.toFixed(1) ?? "0.0"}°`}
                    </text>
                  </g>
                </>
              )}
            </svg>

            {/* Upload / Webcam empty overlay */}
            {mode === "upload" && !uploadUrl && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  void handleUploadFile(e.dataTransfer.files?.[0]);
                }}
                className="flex min-h-[260px] w-full flex-col items-center justify-center gap-2 p-6 text-center text-slate-300 transition-colors hover:bg-slate-900"
              >
                <Upload className="h-9 w-9 text-teal-400" />
                <span className="text-sm font-semibold">{strings.uploadTitle}</span>
                <span className="text-xs text-slate-400">{strings.uploadSubtitle}</span>
              </button>
            )}

            {mode === "webcam" && !webcamActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-900/95 p-6 text-center">
                {webcamLoading ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-teal-400" />
                    <p className="text-sm text-slate-200">{strings.detectingPose}</p>
                  </>
                ) : (
                  <>
                    <Camera className="h-9 w-9 text-teal-400" />
                    <p className="max-w-sm text-sm text-slate-300">
                      {strings.patientOrientationSagittal}
                    </p>
                    <button
                      type="button"
                      id="btn-rom-webcam-start"
                      onClick={() => void startWebcam(facingMode)}
                      className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-500"
                    >
                      <Camera className="h-4 w-4" />
                      {strings.webcamStart}
                    </button>
                  </>
                )}
              </div>
            )}

            {/* Status badge in webcam mode */}
            {mode === "webcam" && webcamActive && (
              <div className="absolute left-3 top-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-teal-300 backdrop-blur">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      webcamPoseFound ? "bg-emerald-400" : "bg-amber-400"
                    }`}
                  />
                  {webcamPoseFound ? strings.webcamTrackingBadge : strings.webcamNoPose}
                </span>
                {delegate && (
                  <span className="rounded-full bg-slate-900/80 px-2 py-1 text-[10px] font-medium text-slate-300 backdrop-blur">
                    {strings.webcamDelegateBadge}: {delegate}
                  </span>
                )}
              </div>
            )}

            {isDetecting && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/75 text-white">
                <Loader2 className="h-7 w-7 animate-spin text-teal-400" />
                <span className="text-xs font-medium">{strings.detectingPose}</span>
              </div>
            )}
          </div>

          {/* Mode-specific controls under stage */}
          <div className="mt-4 space-y-3">
            {mode === "sim" && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700/80 dark:bg-slate-800/40">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="rom-flexion-slider"
                    className="text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {strings.romSliderLabel}
                  </label>
                  <span className="tabular-nums-clinical text-sm font-bold text-teal-700 dark:text-teal-300">
                    {simFlexionDeg}°
                  </span>
                </div>
                <input
                  id="rom-flexion-slider"
                  type="range"
                  min={0}
                  max={140}
                  step={1}
                  value={simFlexionDeg}
                  onChange={(e) => applySimFlexion(Number(e.target.value))}
                  className="mt-2 h-2 w-full cursor-pointer accent-teal-600 dark:accent-teal-400"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  {ROM_PRESETS.map((preset) => {
                    const isSelected = Math.abs(simFlexionDeg - preset.deg) < 1;
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => applySimFlexion(preset.deg)}
                        className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                          isSelected
                            ? preset.isLag
                              ? "border-amber-500 bg-amber-500 text-white"
                              : "border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-500 dark:text-slate-950"
                            : preset.isLag
                              ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300"
                              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {mode === "upload" && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    void handleUploadFile(e.target.files?.[0]);
                    e.currentTarget.value = "";
                  }}
                />
                <button
                  type="button"
                  id="btn-rom-upload-file"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-500"
                >
                  <Upload className="h-4 w-4" />
                  {uploadUrl ? strings.uploadReplace : strings.uploadButton}
                </button>
              </div>
            )}

            {mode === "webcam" && (
              <div className="flex flex-wrap items-center gap-2">
                {webcamActive ? (
                  <button
                    type="button"
                    id="btn-rom-webcam-stop"
                    onClick={stopWebcam}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-rose-500"
                  >
                    <CameraOff className="h-4 w-4" />
                    {strings.webcamStop}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={webcamLoading}
                    onClick={() => void startWebcam(facingMode)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-500 disabled:opacity-50"
                  >
                    <Camera className="h-4 w-4" />
                    {strings.webcamStart}
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleSwitchCamera}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <SwitchCamera className="h-4 w-4" />
                  {strings.webcamSwitchCamera}:{" "}
                  {facingMode === "environment"
                    ? strings.webcamCameraRear
                    : strings.webcamCameraFront}
                </button>
              </div>
            )}

            {errorText && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs font-medium text-rose-800 dark:border-rose-700/60 dark:bg-rose-950/40 dark:text-rose-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{errorText}</span>
              </div>
            )}

            {lowVisibility && (
              <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-medium text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{strings.lowVisibilityWarning}</span>
              </div>
            )}
          </div>
        </div>

        {/* Live metrics & actions */}
        <div className="flex flex-col gap-4 lg:col-span-5">
          {/* Primary benchmark card */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700/80 dark:bg-slate-800/40">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {strings.romLiveAngle}
              </span>
              {frameMetrics && (
                <span
                  className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${romBenchmarkClasses(
                    frameMetrics.classification
                  )}`}
                >
                  {romBenchmarkLabel(frameMetrics.classification, strings)}
                </span>
              )}
            </div>
            <div
              data-testid="rom-live-angle"
              className="tabular-nums-clinical mt-1 text-4xl font-extrabold text-slate-900 dark:text-slate-50"
            >
              {`${(frameMetrics?.flexionDeg ?? 0).toFixed(1)}°`}
            </div>
            {frameMetrics && (
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {strings.sagittalInteriorLabel}: {frameMetrics.interiorAngleDeg.toFixed(1)}° ·{" "}
                {frameMetrics.side === "left" ? strings.sideLeft : strings.sideRight}
              </p>
            )}
          </div>

          {/* 3-card peak stats */}
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900/60">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {strings.romPeakFlexion}
              </div>
              <div className="tabular-nums-clinical mt-1 text-xl font-bold text-teal-700 dark:text-teal-300">
                {`${tracker.peakFlexionDeg.toFixed(1)}°`}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900/60">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {strings.romMinExtension}
              </div>
              <div
                className={`tabular-nums-clinical mt-1 text-xl font-bold ${
                  isExtensionLag
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-slate-900 dark:text-slate-100"
                }`}
              >
                {`${tracker.minFlexionDeg.toFixed(1)}°`}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900/60">
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {strings.romActiveArc}
              </div>
              <div className="tabular-nums-clinical mt-1 text-xl font-bold text-slate-900 dark:text-slate-100">
                {`${tracker.activeArcDeg.toFixed(1)}°`}
              </div>
            </div>
          </div>

          {/* Extension lag warning */}
          {isExtensionLag && (
            <div
              role="status"
              data-testid="rom-extension-lag-warning"
              className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs font-semibold text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{strings.romExtensionLagWarn}</span>
            </div>
          )}

          {/* Flexion trace sparkline */}
          <div className="rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900/60">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>{strings.romActiveArc}</span>
              <span className="tabular-nums-clinical">0°–140°</span>
            </div>
            <svg viewBox="0 0 280 56" className="h-14 w-full overflow-visible">
              <line
                x1="0"
                y1={56 - (90 / 145) * 56}
                x2="280"
                y2={56 - (90 / 145) * 56}
                stroke="rgba(244,63,94,0.3)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              <line
                x1="0"
                y1={56 - (125 / 145) * 56}
                x2="280"
                y2={56 - (125 / 145) * 56}
                stroke="rgba(16,185,129,0.4)"
                strokeDasharray="3 3"
                strokeWidth="1"
              />
              {sparklinePoints && (
                <polyline
                  fill="none"
                  stroke="#0d9488"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  points={sparklinePoints}
                />
              )}
            </svg>
          </div>

          {/* Recorded session badges */}
          {(recordedAromDeg !== null || recordedPromDeg !== null) && (
            <div className="flex flex-wrap gap-2">
              {recordedAromDeg !== null && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-teal-300 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800 dark:border-teal-700/70 dark:bg-teal-950/50 dark:text-teal-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  AROM: {recordedAromDeg.toFixed(1)}° · {strings.romSentToSession}
                </span>
              )}
              {recordedPromDeg !== null && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  PROM: {recordedPromDeg.toFixed(1)}° · {strings.romSentToSession}
                </span>
              )}
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              id="btn-rom-record-arom"
              disabled={tracker.sampleCount === 0}
              onClick={() => handleRecord("arom")}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-teal-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              <CheckCircle2
                className={`h-4 w-4 ${lastRecordedKind === "arom" ? "scale-110" : ""}`}
              />
              {strings.romRecordArom}
            </button>
            <button
              type="button"
              id="btn-rom-record-prom"
              disabled={tracker.sampleCount === 0}
              onClick={() => handleRecord("prom")}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-teal-600 bg-white px-3.5 py-2.5 text-xs font-semibold text-teal-700 transition-colors hover:bg-teal-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-teal-400 dark:bg-slate-900 dark:text-teal-300 dark:hover:bg-teal-950/40"
            >
              <CheckCircle2
                className={`h-4 w-4 ${lastRecordedKind === "prom" ? "scale-110" : ""}`}
              />
              {strings.romRecordProm}
            </button>
            <button
              type="button"
              id="btn-rom-reset"
              onClick={handleResetPeak}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-4 w-4" />
              {strings.romResetPeak}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
