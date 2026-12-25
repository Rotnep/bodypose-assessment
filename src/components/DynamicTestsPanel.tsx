import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  Link2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Timer,
} from "lucide-react";
import {
  POSE_LANDMARK_INDEX,
  type NormalizedLandmark,
  type PatientSex,
  type Point2D,
} from "../biomechanics/kneeAlignment";
import {
  CHAIR_STAND_THRESHOLDS,
  DYNAMIC_VALGUS_THRESHOLDS,
  createChairStandState,
  createDynamicValgusState,
  finalizeChairStandTest,
  finalizeDynamicValgusTest,
  generateChairStandFrame,
  generateMiniSquatFrame,
  getChairStandNormativeBand,
  stepChairStandFrame,
  stepDynamicValgusFrame,
  type ChairStandDemoProfile,
  type ChairStandState,
  type DynamicValgusRisk,
  type DynamicValgusState,
  type MiniSquatDemoProfile,
} from "../biomechanics/dynamicTests";
import {
  PoseServiceError,
  buildCameraConstraints,
  detectPoseFromVideoFrame,
  getPoseLandmarker,
  mapCameraError,
} from "../mediapipe/poseService";
import type { AppLanguage, UIStrings } from "../i18n/translations";

export interface DynamicTestsPanelProps {
  language: AppLanguage;
  strings: UIStrings;
  patientSex: PatientSex;
  attachedSummary: Record<string, unknown> | null;
  onAttachFunctionalSummary: (summary: Record<string, unknown>) => void;
}

type DynamicSubTest = "chair_stand" | "dynamic_valgus";
type DynamicSource = "sim" | "webcam";

const STAGE_SIZE = 320;

const SKELETON_EDGES: ReadonlyArray<[number, number]> = [
  [POSE_LANDMARK_INDEX.RIGHT_SHOULDER, POSE_LANDMARK_INDEX.LEFT_SHOULDER],
  [POSE_LANDMARK_INDEX.RIGHT_SHOULDER, POSE_LANDMARK_INDEX.RIGHT_HIP],
  [POSE_LANDMARK_INDEX.LEFT_SHOULDER, POSE_LANDMARK_INDEX.LEFT_HIP],
  [POSE_LANDMARK_INDEX.RIGHT_HIP, POSE_LANDMARK_INDEX.LEFT_HIP],
  [POSE_LANDMARK_INDEX.RIGHT_HIP, POSE_LANDMARK_INDEX.RIGHT_KNEE],
  [POSE_LANDMARK_INDEX.RIGHT_KNEE, POSE_LANDMARK_INDEX.RIGHT_ANKLE],
  [POSE_LANDMARK_INDEX.LEFT_HIP, POSE_LANDMARK_INDEX.LEFT_KNEE],
  [POSE_LANDMARK_INDEX.LEFT_KNEE, POSE_LANDMARK_INDEX.LEFT_ANKLE],
];

function valgusRiskColor(risk: DynamicValgusRisk): string {
  switch (risk) {
    case "elevated":
      return "#f43f5e";
    case "mild":
      return "#f59e0b";
    default:
      return "#10b981";
  }
}

function valgusRiskClasses(risk: DynamicValgusRisk): string {
  switch (risk) {
    case "elevated":
      return "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700/70 dark:bg-rose-950/50 dark:text-rose-200";
    case "mild":
      return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200";
    default:
      return "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200";
  }
}

function valgusRiskLabel(risk: DynamicValgusRisk, strings: UIStrings): string {
  switch (risk) {
    case "elevated":
      return strings.dynRiskElevated;
    case "mild":
      return strings.dynRiskMild;
    default:
      return strings.dynRiskNormal;
  }
}

function buildPolyline(
  values: readonly number[],
  width: number,
  height: number,
  maxVal: number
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

function mapPoseError(err: unknown, strings: UIStrings): string {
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
      default:
        return strings.errDetectionFailed;
    }
  }
  return strings.errDetectionFailed;
}

export const DynamicTestsPanel: React.FC<DynamicTestsPanelProps> = ({
  strings,
  patientSex,
  attachedSummary,
  onAttachFunctionalSummary,
}) => {
  const [subTest, setSubTest] = useState<DynamicSubTest>("chair_stand");
  const [source, setSource] = useState<DynamicSource>("sim");
  const [chairProfile, setChairProfile] =
    useState<ChairStandDemoProfile>("healthy");
  const [valgusProfile, setValgusProfile] =
    useState<MiniSquatDemoProfile>("neutral");
  const [age, setAge] = useState<number>(68);
  const [isRunning, setIsRunning] = useState<boolean>(false);

  const [chairState, setChairState] = useState<ChairStandState>(() =>
    createChairStandState()
  );
  const [valgusState, setValgusState] = useState<DynamicValgusState>(() =>
    createDynamicValgusState()
  );
  const [landmarks, setLandmarks] = useState<NormalizedLandmark[]>(() =>
    generateChairStandFrame(0, "healthy")
  );
  const [aspectRatio, setAspectRatio] = useState<number>(1);

  // Webcam state
  const [webcamActive, setWebcamActive] = useState(false);
  const [webcamLoading, setWebcamLoading] = useState(false);
  const [webcamPoseFound, setWebcamPoseFound] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const runIdRef = useRef(0);

  // Mutable animation engine refs so ticks stay exact across renders
  const simTimeRef = useRef<number>(0);
  const lastWallMsRef = useRef<number | null>(null);
  const lastUiCommitRef = useRef<number>(0);
  const chairStateRef = useRef<ChairStandState>(chairState);
  const valgusStateRef = useRef<DynamicValgusState>(valgusState);

  const cancelLoop = useCallback(() => {
    runIdRef.current += 1;
    if (rafRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    lastWallMsRef.current = null;
  }, []);

  const stopWebcam = useCallback(() => {
    cancelLoop();
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // Ignore teardown errors.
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
  }, [cancelLoop]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopWebcam();
    };
  }, [stopWebcam]);

  const resetActiveTest = useCallback(
    (
      nextSubTest: DynamicSubTest = subTest,
      nextChairProfile: ChairStandDemoProfile = chairProfile,
      nextValgusProfile: MiniSquatDemoProfile = valgusProfile
    ) => {
      cancelLoop();
      setIsRunning(false);
      simTimeRef.current = 0;
      lastUiCommitRef.current = 0;
      const freshChair = createChairStandState();
      const freshValgus = createDynamicValgusState();
      chairStateRef.current = freshChair;
      valgusStateRef.current = freshValgus;
      setChairState(freshChair);
      setValgusState(freshValgus);
      setErrorText(null);
      if (source === "sim") {
        setAspectRatio(1);
        setLandmarks(
          nextSubTest === "chair_stand"
            ? generateChairStandFrame(0, nextChairProfile)
            : generateMiniSquatFrame(0, nextValgusProfile)
        );
      }
    },
    [cancelLoop, chairProfile, source, subTest, valgusProfile]
  );

  // Demo rAF loop
  useEffect(() => {
    if (source !== "sim" || !isRunning) return;
    const myRunId = runIdRef.current + 1;
    runIdRef.current = myRunId;
    lastWallMsRef.current =
      typeof performance !== "undefined" ? performance.now() : Date.now();

    const stepLoop = () => {
      if (!mountedRef.current || runIdRef.current !== myRunId) return;
      const nowMs =
        typeof performance !== "undefined" ? performance.now() : Date.now();
      const prevWall = lastWallMsRef.current ?? nowMs;
      const dtSec = Math.min(0.1, Math.max(0.016, (nowMs - prevWall) / 1000));
      lastWallMsRef.current = nowMs;
      simTimeRef.current += dtSec;

      const tSec = simTimeRef.current;
      const tMs = tSec * 1000;

      if (subTest === "chair_stand") {
        const frame = generateChairStandFrame(tSec, chairProfile);
        const next = stepChairStandFrame(chairStateRef.current, frame, tMs, {
          aspectRatio: 1,
        });
        chairStateRef.current = next;
        if (next.isComplete || nowMs - lastUiCommitRef.current >= 45) {
          lastUiCommitRef.current = nowMs;
          setLandmarks(frame);
          setChairState(next);
        }
        if (next.isComplete) {
          setIsRunning(false);
          return;
        }
      } else {
        const frame = generateMiniSquatFrame(tSec, valgusProfile);
        const next = stepDynamicValgusFrame(valgusStateRef.current, frame, 1);
        valgusStateRef.current = next;
        if (nowMs - lastUiCommitRef.current >= 45) {
          lastUiCommitRef.current = nowMs;
          setLandmarks(frame);
          setValgusState(next);
        }
      }

      if (typeof requestAnimationFrame === "function") {
        rafRef.current = requestAnimationFrame(stepLoop);
      }
    };

    if (typeof requestAnimationFrame === "function") {
      rafRef.current = requestAnimationFrame(stepLoop);
    }

    return () => {
      if (rafRef.current !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastWallMsRef.current = null;
    };
  }, [chairProfile, isRunning, source, subTest, valgusProfile]);

  const startWebcam = useCallback(async () => {
    stopWebcam();
    const myRunId = runIdRef.current;
    setErrorText(null);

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
        buildCameraConstraints("user")
      );

      if (!mountedRef.current || runIdRef.current !== myRunId) {
        for (const track of localStream.getTracks()) track.stop();
        return;
      }

      streamRef.current = localStream;

      const { instance, delegate } = await getPoseLandmarker("VIDEO");

      if (!mountedRef.current || runIdRef.current !== myRunId) {
        for (const track of localStream.getTracks()) track.stop();
        if (streamRef.current === localStream) {
          streamRef.current = null;
        }
        return;
      }

      setWebcamActive(true);
      setWebcamLoading(false);
      setIsRunning(true);

      const video = videoRef.current;
      if (video) {
        video.srcObject = localStream;
        await video.play().catch(() => {
          // Ignore autoplay restrictions.
        });
      }

      const tick = () => {
        if (!mountedRef.current || runIdRef.current !== myRunId) return;
        const el = videoRef.current;
        if (el && el.readyState >= 2 && el.currentTime !== lastVideoTimeRef.current) {
          lastVideoTimeRef.current = el.currentTime;
          const nowMs =
            typeof performance !== "undefined" ? performance.now() : Date.now();
          const detected = detectPoseFromVideoFrame(instance, el, nowMs, delegate);
          if (detected) {
            const vidAspect =
              el.videoWidth > 0 && el.videoHeight > 0
                ? el.videoWidth / el.videoHeight
                : 4 / 3;
            setAspectRatio(vidAspect);
            setLandmarks(detected.landmarks);
            setWebcamPoseFound(true);
            if (subTest === "chair_stand") {
              const next = stepChairStandFrame(
                chairStateRef.current,
                detected.landmarks,
                nowMs,
                { aspectRatio: vidAspect }
              );
              chairStateRef.current = next;
              setChairState(next);
              if (next.isComplete) {
                setIsRunning(false);
                stopWebcam();
                return;
              }
            } else {
              const next = stepDynamicValgusFrame(
                valgusStateRef.current,
                detected.landmarks,
                vidAspect
              );
              valgusStateRef.current = next;
              setValgusState(next);
            }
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
      if (!mountedRef.current || runIdRef.current !== myRunId) return;
      stopWebcam();
      setIsRunning(false);
      setErrorText(mapPoseError(mapCameraError(err), strings));
    }
  }, [stopWebcam, strings, subTest]);

  const handleToggleRun = useCallback(() => {
    if (source === "webcam") {
      if (webcamActive || webcamLoading) {
        stopWebcam();
        setIsRunning(false);
      } else {
        void startWebcam();
      }
      return;
    }

    if (subTest === "chair_stand" && chairStateRef.current.isComplete) {
      resetActiveTest(subTest, chairProfile, valgusProfile);
      setIsRunning(true);
      return;
    }
    setIsRunning((prev) => !prev);
  }, [
    chairProfile,
    resetActiveTest,
    source,
    startWebcam,
    stopWebcam,
    subTest,
    valgusProfile,
    webcamActive,
    webcamLoading,
  ]);

  const handleSubTestChange = useCallback(
    (next: DynamicSubTest) => {
      if (next === subTest) return;
      stopWebcam();
      setSubTest(next);
      resetActiveTest(next, chairProfile, valgusProfile);
    },
    [chairProfile, resetActiveTest, stopWebcam, subTest, valgusProfile]
  );

  const handleSourceChange = useCallback(
    (next: DynamicSource) => {
      if (next === source) return;
      stopWebcam();
      setSource(next);
      setIsRunning(false);
      simTimeRef.current = 0;
      const freshChair = createChairStandState();
      const freshValgus = createDynamicValgusState();
      chairStateRef.current = freshChair;
      valgusStateRef.current = freshValgus;
      setChairState(freshChair);
      setValgusState(freshValgus);
      setErrorText(null);
      if (next === "sim") {
        setAspectRatio(1);
        setLandmarks(
          subTest === "chair_stand"
            ? generateChairStandFrame(0, chairProfile)
            : generateMiniSquatFrame(0, valgusProfile)
        );
      }
    },
    [chairProfile, source, stopWebcam, subTest, valgusProfile]
  );

  const handleAttach = useCallback(() => {
    if (subTest === "chair_stand") {
      const chairSummary = finalizeChairStandTest(
        chairStateRef.current,
        age,
        patientSex
      );
      const existingValgus = attachedSummary?.dynamic_valgus;
      onAttachFunctionalSummary({
        ...(attachedSummary ?? {}),
        test_type: "chair_stand",
        chair_stand: chairSummary,
        ...(existingValgus ? { dynamic_valgus: existingValgus } : {}),
      });
    } else {
      const valgusSummary = finalizeDynamicValgusTest(valgusStateRef.current);
      onAttachFunctionalSummary({
        ...(attachedSummary ?? {}),
        test_type: "dynamic_valgus",
        dynamic_valgus: valgusSummary,
        peakRightFppaDeg: valgusSummary.peakRightFppaDeg,
        peakLeftFppaDeg: valgusSummary.peakLeftFppaDeg,
        maxPelvicDropDeg: valgusSummary.maxPelvicDropDeg,
        valgusRisk: valgusSummary.valgusRisk,
        trendelenburgFlag: valgusSummary.trendelenburgFlag,
      });
    }
  }, [age, attachedSummary, onAttachFunctionalSummary, patientSex, subTest]);

  const normative = useMemo(
    () => getChairStandNormativeBand(chairState.reps, age, patientSex),
    [age, chairState.reps, patientSex]
  );

  const chairSummary = useMemo(
    () => finalizeChairStandTest(chairState, age, patientSex),
    [age, chairState, patientSex]
  );

  const stageWidth = Math.round(STAGE_SIZE * aspectRatio);
  const toStage = (p: Point2D): Point2D => ({
    x: p.x * stageWidth,
    y: p.y * STAGE_SIZE,
  });

  const rightHip = landmarks[POSE_LANDMARK_INDEX.RIGHT_HIP];
  const leftHip = landmarks[POSE_LANDMARK_INDEX.LEFT_HIP];
  const rightKnee = landmarks[POSE_LANDMARK_INDEX.RIGHT_KNEE];
  const leftKnee = landmarks[POSE_LANDMARK_INDEX.LEFT_KNEE];
  const rightAnkle = landmarks[POSE_LANDMARK_INDEX.RIGHT_ANKLE];
  const leftAnkle = landmarks[POSE_LANDMARK_INDEX.LEFT_ANKLE];
  const nose = landmarks[POSE_LANDMARK_INDEX.NOSE];

  const valgusColor = valgusRiskColor(valgusState.valgusRisk);

  const chairSpark = useMemo(
    () => buildPolyline(chairState.kneeAngleHistory, 280, 62, 100),
    [chairState.kneeAngleHistory]
  );
  const rightFppaSpark = useMemo(
    () =>
      buildPolyline(
        valgusState.fppaHistory.map((s) => s.rightDeg),
        280,
        62,
        30
      ),
    [valgusState.fppaHistory]
  );
  const leftFppaSpark = useMemo(
    () =>
      buildPolyline(
        valgusState.fppaHistory.map((s) => s.leftDeg),
        280,
        62,
        30
      ),
    [valgusState.fppaHistory]
  );

  const normLabel =
    normative.classification === "above_average"
      ? strings.dynNormAbove
      : normative.classification === "average"
        ? strings.dynNormAvg
        : strings.dynNormBelow;

  const normClasses =
    normative.classification === "above_average"
      ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200"
      : normative.classification === "average"
        ? "border-teal-300 bg-teal-50 text-teal-800 dark:border-teal-700/70 dark:bg-teal-950/50 dark:text-teal-200"
        : "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200";

  return (
    <section className="clinical-card p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100">
            <Activity className="h-5 w-5 text-teal-600 dark:text-teal-400" />
            {strings.dynTitle}
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            {strings.dynSubtitle}
          </p>
        </div>

        {/* Source toggle */}
        <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-800/80">
          <button
            type="button"
            onClick={() => handleSourceChange("sim")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              source === "sim"
                ? "bg-teal-600 text-white shadow-sm dark:bg-teal-500 dark:text-slate-950"
                : "text-slate-700 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-slate-700/70"
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            {strings.dynSourceSim}
          </button>
          <button
            type="button"
            onClick={() => handleSourceChange("webcam")}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              source === "webcam"
                ? "bg-teal-600 text-white shadow-sm dark:bg-teal-500 dark:text-slate-950"
                : "text-slate-700 hover:bg-white/70 dark:text-slate-300 dark:hover:bg-slate-700/70"
            }`}
          >
            <Camera className="h-3.5 w-3.5" />
            {strings.dynSourceWebcam}
          </button>
        </div>
      </div>

      {/* Sub-test selector */}
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          id="btn-dyn-test-chair"
          onClick={() => handleSubTestChange("chair_stand")}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
            subTest === "chair_stand"
              ? "border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-500 dark:text-slate-950"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-700"
          }`}
        >
          <Timer className="h-4 w-4" />
          {strings.dynTestChairStand}
        </button>
        <button
          type="button"
          id="btn-dyn-test-valgus"
          onClick={() => handleSubTestChange("dynamic_valgus")}
          className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
            subTest === "dynamic_valgus"
              ? "border-teal-600 bg-teal-600 text-white dark:border-teal-500 dark:bg-teal-500 dark:text-slate-950"
              : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-700"
          }`}
        >
          <Activity className="h-4 w-4" />
          {strings.dynTestValgus}
        </button>
      </div>

      {/* Scenario & Age controls */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700/80 dark:bg-slate-800/40">
        {source === "sim" ? (
          <div className="flex flex-wrap items-center gap-2">
            {subTest === "chair_stand" ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setChairProfile("healthy");
                    resetActiveTest("chair_stand", "healthy", valgusProfile);
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    chairProfile === "healthy"
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-300 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  {strings.dynProfileHealthy}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChairProfile("weak_quad");
                    resetActiveTest("chair_stand", "weak_quad", valgusProfile);
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    chairProfile === "weak_quad"
                      ? "border-amber-600 bg-amber-600 text-white"
                      : "border-slate-300 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  {strings.dynProfileWeakQuad}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setValgusProfile("neutral");
                    resetActiveTest("dynamic_valgus", chairProfile, "neutral");
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    valgusProfile === "neutral"
                      ? "border-emerald-600 bg-emerald-600 text-white"
                      : "border-slate-300 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  {strings.dynProfileNeutralSquat}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setValgusProfile("valgus_pelvic_drop");
                    resetActiveTest(
                      "dynamic_valgus",
                      chairProfile,
                      "valgus_pelvic_drop"
                    );
                  }}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    valgusProfile === "valgus_pelvic_drop"
                      ? "border-rose-600 bg-rose-600 text-white"
                      : "border-slate-300 bg-white text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                  }`}
                >
                  {strings.dynProfileValgusDrop}
                </button>
              </>
            )}
          </div>
        ) : (
          <div className="text-xs font-medium text-slate-600 dark:text-slate-300">
            {strings.patientOrientationAnterior}
          </div>
        )}

        {subTest === "chair_stand" && (
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <span>{strings.dynAgeLabel}</span>
            <input
              id="input-dyn-age"
              type="number"
              min={18}
              max={100}
              value={age}
              onChange={(e) => {
                const parsed = Number(e.target.value);
                if (Number.isFinite(parsed)) {
                  setAge(Math.min(100, Math.max(18, Math.round(parsed))));
                }
              }}
              className="tabular-nums-clinical w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-center text-xs font-bold text-slate-900 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
            />
          </label>
        )}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        {/* Live Skeleton Stage + Sparkline */}
        <div className="lg:col-span-6">
          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-900 dark:border-slate-700">
            {source === "webcam" && (
              <video
                ref={videoRef}
                muted
                playsInline
                className={`block max-h-[340px] w-full object-contain ${
                  webcamActive ? "opacity-100" : "opacity-0"
                }`}
              />
            )}

            <svg
              viewBox={`0 0 ${stageWidth} ${STAGE_SIZE}`}
              className={
                source === "sim"
                  ? "mx-auto block h-auto max-h-[340px] w-full bg-slate-900"
                  : "pointer-events-none absolute inset-0 h-full w-full"
              }
              role="img"
              aria-label={strings.dynTitle}
            >
              {source === "sim" && (
                <defs>
                  <pattern
                    id="dyn-grid"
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
              {source === "sim" && (
                <>
                  <rect width={stageWidth} height={STAGE_SIZE} fill="url(#dyn-grid)" />
                  <line
                    x1="20"
                    y1={STAGE_SIZE * 0.9}
                    x2={stageWidth - 20}
                    y2={STAGE_SIZE * 0.9}
                    stroke="rgba(148,163,184,0.3)"
                    strokeWidth="2"
                  />
                  {subTest === "chair_stand" && (
                    <rect
                      x={stageWidth * 0.3}
                      y={STAGE_SIZE * 0.62}
                      width={stageWidth * 0.4}
                      height={12}
                      rx="4"
                      fill="rgba(71,85,105,0.55)"
                      stroke="rgba(148,163,184,0.35)"
                      strokeWidth="1"
                    />
                  )}
                </>
              )}

              {/* Pelvic horizontal level line in valgus screen */}
              {subTest === "dynamic_valgus" && rightHip && leftHip && (
                <>
                  <line
                    x1={stageWidth * 0.25}
                    y1={toStage(rightHip).y}
                    x2={stageWidth * 0.75}
                    y2={toStage(rightHip).y}
                    stroke="rgba(148,163,184,0.45)"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />
                  {/* Hip-ankle mechanical axes */}
                  {rightAnkle && (
                    <line
                      x1={toStage(rightHip).x}
                      y1={toStage(rightHip).y}
                      x2={toStage(rightAnkle).x}
                      y2={toStage(rightAnkle).y}
                      stroke="rgba(226,232,240,0.45)"
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                    />
                  )}
                  {leftAnkle && (
                    <line
                      x1={toStage(leftHip).x}
                      y1={toStage(leftHip).y}
                      x2={toStage(leftAnkle).x}
                      y2={toStage(leftAnkle).y}
                      stroke="rgba(226,232,240,0.45)"
                      strokeWidth="1.5"
                      strokeDasharray="4 4"
                    />
                  )}
                </>
              )}

              {/* Skeleton lines */}
              {SKELETON_EDGES.map(([aIdx, bIdx]) => {
                const a = landmarks[aIdx];
                const b = landmarks[bIdx];
                if (!a || !b) return null;
                const pA = toStage(a);
                const pB = toStage(b);
                const isPelvis =
                  aIdx === POSE_LANDMARK_INDEX.RIGHT_HIP &&
                  bIdx === POSE_LANDMARK_INDEX.LEFT_HIP;
                const stroke =
                  subTest === "dynamic_valgus" && isPelvis && valgusState.trendelenburgFlag
                    ? "#f59e0b"
                    : "#2dd4bf";
                return (
                  <line
                    key={`${aIdx}-${bIdx}`}
                    x1={pA.x}
                    y1={pA.y}
                    x2={pB.x}
                    y2={pB.y}
                    stroke={stroke}
                    strokeWidth={isPelvis ? 5 : 4}
                    strokeLinecap="round"
                  />
                );
              })}

              {/* Head circle */}
              {nose && (
                <circle
                  cx={toStage(nose).x}
                  cy={toStage(nose).y}
                  r="13"
                  fill="rgba(30,41,59,0.9)"
                  stroke="#94a3b8"
                  strokeWidth="2"
                />
              )}

              {/* Joint markers */}
              {[rightHip, leftHip, rightAnkle, leftAnkle].map((pt, i) => {
                if (!pt) return null;
                const sPt = toStage(pt);
                return (
                  <circle
                    key={`joint-${i}`}
                    cx={sPt.x}
                    cy={sPt.y}
                    r="5.5"
                    fill="#0f766e"
                    stroke="#f8fafc"
                    strokeWidth="2"
                  />
                );
              })}
              {[rightKnee, leftKnee].map((pt, i) => {
                if (!pt) return null;
                const sPt = toStage(pt);
                return (
                  <circle
                    key={`knee-${i}`}
                    cx={sPt.x}
                    cy={sPt.y}
                    r="7"
                    fill={subTest === "dynamic_valgus" ? valgusColor : "#14b8a6"}
                    stroke="#f8fafc"
                    strokeWidth="2"
                  />
                );
              })}

              {/* Live readout overlay */}
              <g transform="translate(12, 12)">
                <rect
                  width="118"
                  height="26"
                  rx="6"
                  fill="rgba(15,23,42,0.82)"
                  stroke="rgba(45,212,191,0.5)"
                  strokeWidth="1"
                />
                <text
                  x="10"
                  y="17"
                  fill="#f8fafc"
                  fontSize="11"
                  fontWeight="700"
                >
                  {subTest === "chair_stand"
                    ? `${chairState.currentKneeFlexionDeg.toFixed(1)}° · ${chairState.phase.toUpperCase()}`
                    : `R ${valgusState.currentRightFppaDeg.toFixed(1)}° | L ${valgusState.currentLeftFppaDeg.toFixed(1)}°`}
                </text>
              </g>
            </svg>

            {source === "webcam" && !webcamActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/95 p-6 text-center">
                {webcamLoading ? (
                  <>
                    <Loader2 className="h-8 w-8 animate-spin text-teal-400" />
                    <span className="text-sm text-slate-200">{strings.detectingPose}</span>
                  </>
                ) : (
                  <>
                    <Camera className="h-9 w-9 text-teal-400" />
                    <p className="text-xs text-slate-300">{strings.webcamIdleBody}</p>
                  </>
                )}
              </div>
            )}

            {source === "webcam" && webcamActive && (
              <span className="absolute right-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-semibold text-teal-300">
                <span
                  className={`h-2 w-2 rounded-full ${
                    webcamPoseFound ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                {webcamPoseFound ? strings.webcamTrackingBadge : strings.webcamNoPose}
              </span>
            )}
          </div>

          {/* Sparkline chart */}
          <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900/60">
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>
                {subTest === "chair_stand"
                  ? "Knee Flexion (°)"
                  : "FPPA R (Teal) / L (Sky)"}
              </span>
              <span className="tabular-nums-clinical">
                {subTest === "chair_stand" ? "0°–100°" : "0°–30°"}
              </span>
            </div>
            <svg viewBox="0 0 280 62" className="h-16 w-full overflow-visible">
              {subTest === "chair_stand" ? (
                <>
                  <line
                    x1="0"
                    y1={62 - (CHAIR_STAND_THRESHOLDS.standingFlexionDeg / 100) * 62}
                    x2="280"
                    y2={62 - (CHAIR_STAND_THRESHOLDS.standingFlexionDeg / 100) * 62}
                    stroke="rgba(16,185,129,0.4)"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1="0"
                    y1={62 - (CHAIR_STAND_THRESHOLDS.seatedFlexionDeg / 100) * 62}
                    x2="280"
                    y2={62 - (CHAIR_STAND_THRESHOLDS.seatedFlexionDeg / 100) * 62}
                    stroke="rgba(148,163,184,0.4)"
                    strokeDasharray="3 3"
                  />
                  {chairSpark && (
                    <polyline
                      fill="none"
                      stroke="#0d9488"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={chairSpark}
                    />
                  )}
                </>
              ) : (
                <>
                  <line
                    x1="0"
                    y1={62 - (DYNAMIC_VALGUS_THRESHOLDS.mildMinDeg / 30) * 62}
                    x2="280"
                    y2={62 - (DYNAMIC_VALGUS_THRESHOLDS.mildMinDeg / 30) * 62}
                    stroke="rgba(245,158,11,0.45)"
                    strokeDasharray="3 3"
                  />
                  <line
                    x1="0"
                    y1={62 - (DYNAMIC_VALGUS_THRESHOLDS.elevatedMinExclusiveDeg / 30) * 62}
                    x2="280"
                    y2={62 - (DYNAMIC_VALGUS_THRESHOLDS.elevatedMinExclusiveDeg / 30) * 62}
                    stroke="rgba(244,63,94,0.5)"
                    strokeDasharray="3 3"
                  />
                  {rightFppaSpark && (
                    <polyline
                      fill="none"
                      stroke="#0d9488"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={rightFppaSpark}
                    />
                  )}
                  {leftFppaSpark && (
                    <polyline
                      fill="none"
                      stroke="#0ea5e9"
                      strokeWidth="2"
                      strokeDasharray="4 2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={leftFppaSpark}
                    />
                  )}
                </>
              )}
            </svg>
          </div>
        </div>

        {/* Metrics & Controls */}
        <div className="flex flex-col gap-4 lg:col-span-6">
          {subTest === "chair_stand" ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700/80 dark:bg-slate-800/40">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {strings.dynRepsLabel}
                  </div>
                  <div
                    data-testid="dyn-chair-reps"
                    className="tabular-nums-clinical mt-1 text-3xl font-extrabold text-teal-700 dark:text-teal-300"
                  >
                    {chairState.reps}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700/80 dark:bg-slate-800/40">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {strings.dynTimerLabel}
                  </div>
                  <div className="tabular-nums-clinical mt-1 text-3xl font-extrabold text-slate-900 dark:text-slate-100">
                    {`${chairState.elapsedSec.toFixed(1)}s`}
                    <span className="ml-1 text-sm font-medium text-slate-400">
                      / 30s
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900/60">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {strings.dynTrunkLeanLabel}
                  </div>
                  <div
                    className={`tabular-nums-clinical mt-1 text-2xl font-bold ${
                      chairState.peakTrunkLeanDeg >=
                      CHAIR_STAND_THRESHOLDS.weakQuadTrunkLeanDeg
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {`${chairState.peakTrunkLeanDeg.toFixed(1)}°`}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900/60">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {strings.dynHipShiftLabel}
                  </div>
                  <div
                    className={`tabular-nums-clinical mt-1 text-2xl font-bold ${
                      chairState.peakHipShiftAsymmetryPct >=
                      CHAIR_STAND_THRESHOLDS.weakQuadHipShiftPct
                        ? "text-amber-600 dark:text-amber-400"
                        : "text-slate-900 dark:text-slate-100"
                    }`}
                  >
                    {`${chairState.peakHipShiftAsymmetryPct.toFixed(1)}%`}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/60">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">
                    {strings.dynNormativeLabel} ({normative.ageBand},{" "}
                    {patientSex === "male" ? strings.sexMale : strings.sexFemale})
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${normClasses}`}
                  >
                    {normLabel}
                  </span>
                </div>
                <p className="tabular-nums-clinical mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {strings.referenceBandLabel}: {normative.min}–{normative.max}
                </p>
                {chairSummary.quadWeaknessCue && chairState.elapsedSec > 0 && (
                  <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2.5 text-xs font-medium text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{strings.dynProfileWeakQuad}</span>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700/80 dark:bg-slate-800/40">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {strings.dynFppaRight}
                  </div>
                  <div className="tabular-nums-clinical mt-1 text-3xl font-extrabold text-teal-700 dark:text-teal-300">
                    {`${valgusState.peakRightFppaDeg.toFixed(1)}°`}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-700/80 dark:bg-slate-800/40">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {strings.dynFppaLeft}
                  </div>
                  <div className="tabular-nums-clinical mt-1 text-3xl font-extrabold text-sky-700 dark:text-sky-300">
                    {`${valgusState.peakLeftFppaDeg.toFixed(1)}°`}
                  </div>
                </div>
                <div className="col-span-2 rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-700 dark:bg-slate-900/60">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {strings.dynPelvicDrop}
                      </div>
                      <div
                        className={`tabular-nums-clinical mt-1 text-2xl font-bold ${
                          valgusState.trendelenburgFlag
                            ? "text-amber-600 dark:text-amber-400"
                            : "text-slate-900 dark:text-slate-100"
                        }`}
                      >
                        {`${valgusState.maxPelvicDropDeg.toFixed(1)}°`}
                      </div>
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${valgusRiskClasses(
                        valgusState.valgusRisk
                      )}`}
                    >
                      {valgusRiskLabel(valgusState.valgusRisk, strings)}
                    </span>
                  </div>

                  {valgusState.trendelenburgFlag && (
                    <div
                      data-testid="dyn-trendelenburg-flag"
                      className="mt-3 flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200"
                    >
                      <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      <span>{strings.dynTrendelenburgFlag}</span>
                    </div>
                  )}
                </div>
              </div>
            </>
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

          {/* Action buttons */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              id="btn-dyn-toggle"
              onClick={handleToggleRun}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors ${
                isRunning || webcamActive
                  ? "bg-amber-600 hover:bg-amber-500"
                  : "bg-teal-600 hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              }`}
            >
              {isRunning || webcamActive ? (
                <>
                  {source === "webcam" ? (
                    <CameraOff className="h-4 w-4" />
                  ) : (
                    <Pause className="h-4 w-4" />
                  )}
                  {strings.dynPause}
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  {strings.dynStart}
                </>
              )}
            </button>
            <button
              type="button"
              id="btn-dyn-reset"
              onClick={() => resetActiveTest()}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-4 w-4" />
              {strings.dynReset}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              id="btn-dyn-attach"
              onClick={handleAttach}
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl border border-teal-600 bg-teal-50 px-4 py-2.5 text-xs font-semibold text-teal-800 transition-colors hover:bg-teal-100 dark:border-teal-500 dark:bg-teal-950/40 dark:text-teal-200 dark:hover:bg-teal-950/70"
            >
              <Link2 className="h-4 w-4" />
              {strings.dynAttachSession}
            </button>
            {attachedSummary && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {strings.dynAttachedBadge}
              </span>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
