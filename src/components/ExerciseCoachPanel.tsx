import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  POSE_LANDMARK_INDEX,
  type NormalizedLandmark,
  type Point2D,
} from "../biomechanics/kneeAlignment";
import {
  COACH_EXERCISES,
  buildCoachSessionSummary,
  createCoachState,
  generateExerciseCoachFrame,
  stepCoachFrame,
  type CoachExerciseId,
  type CoachState,
  type CoachWarningCode,
} from "../biomechanics/exerciseCoach";
import {
  PoseServiceError,
  buildCameraConstraints,
  detectPoseFromVideoFrame,
  getPoseLandmarker,
  mapCameraError,
} from "../mediapipe/poseService";
import type { AppLanguage, UIStrings } from "../i18n/translations";

export interface ExerciseCoachPanelProps {
  language: AppLanguage;
  strings: UIStrings;
}

type CoachSource = "sim" | "webcam";

const STAGE_SIZE = 320;

const EXERCISE_ORDER: ReadonlyArray<CoachExerciseId> = [
  "ex_ckc_sit_to_stand",
  "ex_ckc_wall_mini_squat",
  "ex_knee_slr",
  "ex_knee_heel_slide",
];

const ANTERIOR_EDGES: ReadonlyArray<[number, number]> = [
  [POSE_LANDMARK_INDEX.RIGHT_SHOULDER, POSE_LANDMARK_INDEX.LEFT_SHOULDER],
  [POSE_LANDMARK_INDEX.RIGHT_SHOULDER, POSE_LANDMARK_INDEX.RIGHT_HIP],
  [POSE_LANDMARK_INDEX.LEFT_SHOULDER, POSE_LANDMARK_INDEX.LEFT_HIP],
  [POSE_LANDMARK_INDEX.RIGHT_HIP, POSE_LANDMARK_INDEX.LEFT_HIP],
  [POSE_LANDMARK_INDEX.RIGHT_HIP, POSE_LANDMARK_INDEX.RIGHT_KNEE],
  [POSE_LANDMARK_INDEX.RIGHT_KNEE, POSE_LANDMARK_INDEX.RIGHT_ANKLE],
  [POSE_LANDMARK_INDEX.LEFT_HIP, POSE_LANDMARK_INDEX.LEFT_KNEE],
  [POSE_LANDMARK_INDEX.LEFT_KNEE, POSE_LANDMARK_INDEX.LEFT_ANKLE],
];

const SAGITTAL_EDGES: ReadonlyArray<[number, number]> = [
  [POSE_LANDMARK_INDEX.RIGHT_SHOULDER, POSE_LANDMARK_INDEX.RIGHT_HIP],
  [POSE_LANDMARK_INDEX.RIGHT_HIP, POSE_LANDMARK_INDEX.RIGHT_KNEE],
  [POSE_LANDMARK_INDEX.RIGHT_KNEE, POSE_LANDMARK_INDEX.RIGHT_ANKLE],
  [POSE_LANDMARK_INDEX.RIGHT_ANKLE, POSE_LANDMARK_INDEX.RIGHT_HEEL],
  [POSE_LANDMARK_INDEX.RIGHT_HEEL, POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX],
];

function cancelSpeech(): void {
  if (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    window.speechSynthesis &&
    typeof window.speechSynthesis.cancel === "function"
  ) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore speech cancellation errors in restricted browsers.
    }
  }
}

function speakCue(text: string, language: AppLanguage): void {
  if (
    !text ||
    typeof window === "undefined" ||
    !("speechSynthesis" in window) ||
    !window.speechSynthesis ||
    typeof window.speechSynthesis.speak !== "function" ||
    typeof SpeechSynthesisUtterance === "undefined"
  ) {
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = language === "th" ? "th-TH" : "en-US";
    utterance.rate = 0.92;
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore speech synthesis errors on headless/unsupported engines.
  }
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

export const ExerciseCoachPanel: React.FC<ExerciseCoachPanelProps> = ({
  language,
  strings,
}) => {
  const [exerciseId, setExerciseId] =
    useState<CoachExerciseId>("ex_ckc_sit_to_stand");
  const [source, setSource] = useState<CoachSource>("sim");
  const [injectError, setInjectError] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [copied, setCopied] = useState(false);

  const [coachState, setCoachState] = useState<CoachState>(() =>
    createCoachState("ex_ckc_sit_to_stand")
  );
  const [landmarks, setLandmarks] = useState<NormalizedLandmark[]>(() =>
    generateExerciseCoachFrame("ex_ckc_sit_to_stand", 0, false)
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
  const copyTimerRef = useRef<number | null>(null);

  const simTimeRef = useRef<number>(0);
  const lastWallMsRef = useRef<number | null>(null);
  const lastUiCommitRef = useRef<number>(0);
  const coachStateRef = useRef<CoachState>(coachState);
  const lastSpokenEventIdRef = useRef<number>(0);
  const lastCommittedSpeechIdRef = useRef<number>(0);
  const injectErrorRef = useRef<boolean>(injectError);

  useEffect(() => {
    injectErrorRef.current = injectError;
  }, [injectError]);

  const spec = COACH_EXERCISES[exerciseId];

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
      cancelSpeech();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
        copyTimerRef.current = null;
      }
    };
  }, [stopWebcam]);

  // Voice Coach cue effect: fires ONLY when speechEventId increments
  useEffect(() => {
    if (!voiceEnabled) {
      lastSpokenEventIdRef.current = coachState.speechEventId;
      return;
    }
    if (coachState.speechEventId > lastSpokenEventIdRef.current) {
      lastSpokenEventIdRef.current = coachState.speechEventId;
      const text =
        language === "th"
          ? coachState.lastSpeechText_th
          : coachState.lastSpeechText_en;
      if (text) {
        speakCue(text, language);
      }
    }
  }, [
    coachState.lastSpeechText_en,
    coachState.lastSpeechText_th,
    coachState.speechEventId,
    language,
    voiceEnabled,
  ]);

  const resetSet = useCallback(
    (
      nextExercise: CoachExerciseId = exerciseId,
      nextInjectError: boolean = injectError
    ) => {
      cancelLoop();
      cancelSpeech();
      setIsRunning(false);
      simTimeRef.current = 0;
      lastUiCommitRef.current = 0;
      lastSpokenEventIdRef.current = 0;
      lastCommittedSpeechIdRef.current = 0;
      const fresh = createCoachState(nextExercise);
      coachStateRef.current = fresh;
      setCoachState(fresh);
      setErrorText(null);
      if (source === "sim") {
        setAspectRatio(1);
        setLandmarks(
          generateExerciseCoachFrame(
            nextExercise,
            nextInjectError ? 1.5 : 0,
            nextInjectError
          )
        );
      }
    },
    [cancelLoop, exerciseId, injectError, source]
  );

  // Demo rAF loop
  useEffect(() => {
    if (source !== "sim" || !isRunning) return;
    const myRunId = runIdRef.current + 1;
    runIdRef.current = myRunId;
    lastWallMsRef.current =
      typeof performance !== "undefined" ? performance.now() : Date.now();

    const tick = () => {
      if (!mountedRef.current || runIdRef.current !== myRunId) return;
      const nowMs =
        typeof performance !== "undefined" ? performance.now() : Date.now();
      const prevWall = lastWallMsRef.current ?? nowMs;
      const dtSec = Math.min(0.1, Math.max(0.016, (nowMs - prevWall) / 1000));
      lastWallMsRef.current = nowMs;
      simTimeRef.current += dtSec;

      const tSec = simTimeRef.current;
      const tMs = tSec * 1000;
      const frame = generateExerciseCoachFrame(
        exerciseId,
        tSec,
        injectErrorRef.current
      );
      const next = stepCoachFrame(coachStateRef.current, frame, tMs, 1);
      coachStateRef.current = next;

      if (
        next.isComplete ||
        next.speechEventId !== lastCommittedSpeechIdRef.current ||
        nowMs - lastUiCommitRef.current >= 45
      ) {
        lastUiCommitRef.current = nowMs;
        lastCommittedSpeechIdRef.current = next.speechEventId;
        setLandmarks(frame);
        setCoachState(next);
      }

      if (next.isComplete) {
        setIsRunning(false);
        return;
      }

      if (typeof requestAnimationFrame === "function") {
        rafRef.current = requestAnimationFrame(tick);
      }
    };

    if (typeof requestAnimationFrame === "function") {
      rafRef.current = requestAnimationFrame(tick);
    }

    return () => {
      if (rafRef.current !== null && typeof cancelAnimationFrame === "function") {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      lastWallMsRef.current = null;
    };
  }, [exerciseId, isRunning, source]);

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
            const next = stepCoachFrame(
              coachStateRef.current,
              detected.landmarks,
              nowMs,
              vidAspect
            );
            coachStateRef.current = next;
            setCoachState(next);
            if (next.isComplete) {
              setIsRunning(false);
              stopWebcam();
              return;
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
  }, [stopWebcam, strings]);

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

    if (coachStateRef.current.isComplete) {
      resetSet(exerciseId, injectError);
      setIsRunning(true);
      return;
    }
    setIsRunning((prev) => !prev);
  }, [
    exerciseId,
    injectError,
    resetSet,
    source,
    startWebcam,
    stopWebcam,
    webcamActive,
    webcamLoading,
  ]);

  const handleExerciseSelect = useCallback(
    (nextId: CoachExerciseId) => {
      if (nextId === exerciseId) return;
      stopWebcam();
      cancelSpeech();
      setExerciseId(nextId);
      resetSet(nextId, injectError);
    },
    [exerciseId, injectError, resetSet, stopWebcam]
  );

  const handleSourceChange = useCallback(
    (next: CoachSource) => {
      if (next === source) return;
      stopWebcam();
      cancelSpeech();
      setSource(next);
      setIsRunning(false);
      simTimeRef.current = 0;
      lastSpokenEventIdRef.current = 0;
      const fresh = createCoachState(exerciseId);
      coachStateRef.current = fresh;
      setCoachState(fresh);
      setErrorText(null);
      if (next === "sim") {
        setAspectRatio(1);
        setLandmarks(
          generateExerciseCoachFrame(
            exerciseId,
            injectError ? 1.5 : 0,
            injectError
          )
        );
      }
    },
    [exerciseId, injectError, source, stopWebcam]
  );

  const handleToggleInjectError = useCallback(() => {
    setInjectError((prev) => {
      const next = !prev;
      if (source === "sim" && !isRunning) {
        setLandmarks(
          generateExerciseCoachFrame(exerciseId, next ? 1.5 : 0, next)
        );
      }
      return next;
    });
  }, [exerciseId, isRunning, source]);

  const handleToggleVoice = useCallback(() => {
    setVoiceEnabled((prev) => {
      const next = !prev;
      if (!next) {
        cancelSpeech();
      } else {
        lastSpokenEventIdRef.current = coachStateRef.current.speechEventId;
      }
      return next;
    });
  }, []);

  const summary = useMemo(
    () => buildCoachSessionSummary(coachState),
    [coachState]
  );

  const handleCopySummary = useCallback(async () => {
    const payload = JSON.stringify(summary, null, 2);
    let ok = false;
    try {
      if (
        typeof navigator !== "undefined" &&
        navigator.clipboard &&
        typeof navigator.clipboard.writeText === "function"
      ) {
        await navigator.clipboard.writeText(payload);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok && typeof document !== "undefined") {
      try {
        const ta = document.createElement("textarea");
        ta.value = payload;
        ta.setAttribute("readonly", "true");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        ok = document.execCommand("copy");
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        if (mountedRef.current) {
          setCopied(false);
        }
      }, 2200);
    }
  }, [summary]);

  const hasWarning = coachState.activeWarning !== null;
  const feedbackText =
    language === "th"
      ? coachState.lastSpeechText_th || spec.precaution_th
      : coachState.lastSpeechText_en || spec.precaution_en;

  const progressPct = Math.min(
    100,
    Math.round((coachState.reps / Math.max(1, coachState.targetReps)) * 100)
  );

  const stageWidth = Math.round(STAGE_SIZE * aspectRatio);
  const toStage = (p: Point2D): Point2D => ({
    x: p.x * stageWidth,
    y: p.y * STAGE_SIZE,
  });

  const activeEdges =
    spec.cameraView === "sagittal" ? SAGITTAL_EDGES : ANTERIOR_EDGES;
  const activeNose = landmarks[POSE_LANDMARK_INDEX.NOSE];
  const kneeHighlightIndices =
    spec.cameraView === "sagittal"
      ? [POSE_LANDMARK_INDEX.RIGHT_KNEE]
      : [POSE_LANDMARK_INDEX.RIGHT_KNEE, POSE_LANDMARK_INDEX.LEFT_KNEE];

  const nonZeroWarnings = (
    Object.entries(coachState.warningCounts) as Array<[CoachWarningCode, number]>
  ).filter(([, count]) => count > 0);

  return (
    <section className="clinical-card p-4 sm:p-6">
      {/* Header + Voice & Source controls */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-xl font-extrabold text-slate-900 dark:text-slate-50">
            <Sparkles className="h-6 w-6 text-teal-600 dark:text-teal-400" />
            {strings.coachTitle}
          </h2>
          <p className="mt-1 text-base text-slate-600 dark:text-slate-300">
            {strings.coachSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="btn-coach-voice"
            aria-pressed={voiceEnabled}
            onClick={handleToggleVoice}
            className={`inline-flex min-h-[52px] items-center gap-2 rounded-xl border px-4 text-base font-bold transition-colors ${
              voiceEnabled
                ? "border-teal-600 bg-teal-600 text-white shadow-sm dark:border-teal-400 dark:bg-teal-500 dark:text-slate-950"
                : "border-slate-300 bg-white text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            }`}
          >
            {voiceEnabled ? (
              <Volume2 className="h-5 w-5" />
            ) : (
              <VolumeX className="h-5 w-5" />
            )}
            {voiceEnabled ? strings.coachVoiceOn : strings.coachVoiceOff}
          </button>

          <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => handleSourceChange("sim")}
              className={`min-h-[44px] rounded-lg px-3.5 text-sm font-bold transition-colors ${
                source === "sim"
                  ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                  : "text-slate-700 dark:text-slate-300"
              }`}
            >
              {strings.coachSourceSim}
            </button>
            <button
              type="button"
              onClick={() => handleSourceChange("webcam")}
              className={`min-h-[44px] rounded-lg px-3.5 text-sm font-bold transition-colors ${
                source === "webcam"
                  ? "bg-teal-600 text-white dark:bg-teal-500 dark:text-slate-950"
                  : "text-slate-700 dark:text-slate-300"
              }`}
            >
              {strings.coachSourceWebcam}
            </button>
          </div>
        </div>
      </div>

      {/* Senior safety banner */}
      <div className="mt-4 flex items-start gap-3 rounded-2xl border-2 border-amber-300 bg-amber-50 p-3.5 text-base font-semibold text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-100">
        <ShieldAlert className="mt-0.5 h-6 w-6 shrink-0 text-amber-600 dark:text-amber-400" />
        <span>{strings.coachSafetyBanner}</span>
      </div>

      {/* Exercise selector grid */}
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {EXERCISE_ORDER.map((id) => {
          const item = COACH_EXERCISES[id];
          const active = id === exerciseId;
          return (
            <button
              key={id}
              type="button"
              id={`btn-coach-ex-${id}`}
              onClick={() => handleExerciseSelect(id)}
              className={`flex min-h-[68px] flex-col items-start justify-between rounded-2xl border-2 p-3 text-left transition-colors ${
                active
                  ? "border-teal-600 bg-teal-50 text-teal-950 shadow-sm dark:border-teal-400 dark:bg-teal-950/50 dark:text-teal-100"
                  : "border-slate-200 bg-white text-slate-800 hover:border-teal-300 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:hover:border-teal-600"
              }`}
            >
              <span className="text-sm font-extrabold leading-snug">
                {language === "th" ? item.name_th : item.name_en}
              </span>
              <span className="mt-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
                Tier {item.tier} ·{" "}
                {item.cameraView === "anterior"
                  ? strings.viewAnterior
                  : strings.viewSagittal}
              </span>
            </button>
          );
        })}
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-12">
        {/* Live coach stage + feedback banner */}
        <div className="flex flex-col gap-3 lg:col-span-6">
          <div
            data-testid="coach-feedback-banner"
            role="status"
            className={`flex min-h-[64px] items-center gap-3 rounded-2xl border-2 px-4 py-3 text-lg font-extrabold transition-colors ${
              hasWarning
                ? "border-amber-500 bg-amber-100 text-amber-950 dark:border-amber-400 dark:bg-amber-950/70 dark:text-amber-100"
                : "border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-400 dark:bg-emerald-950/60 dark:text-emerald-100"
            }`}
          >
            {hasWarning ? (
              <AlertTriangle className="h-7 w-7 shrink-0 text-amber-600 dark:text-amber-400" />
            ) : (
              <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-600 dark:text-emerald-400" />
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-bold uppercase tracking-wide opacity-75">
                {hasWarning
                  ? coachState.activeWarning?.replace(/_/g, " ")
                  : strings.coachNormalForm}
              </div>
              <div className="leading-snug">{feedbackText}</div>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-2xl border-2 border-slate-200 bg-slate-900 dark:border-slate-700">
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
              aria-label={language === "th" ? spec.name_th : spec.name_en}
            >
              {source === "sim" && (
                <>
                  <defs>
                    <pattern
                      id="coach-grid"
                      width="28"
                      height="28"
                      patternUnits="userSpaceOnUse"
                    >
                      <path
                        d="M 28 0 L 0 0 0 28"
                        fill="none"
                        stroke="rgba(148,163,184,0.12)"
                        strokeWidth="1"
                      />
                    </pattern>
                  </defs>
                  <rect width={stageWidth} height={STAGE_SIZE} fill="url(#coach-grid)" />
                  {/* Floor / mat guide line */}
                  <line
                    x1="16"
                    y1={spec.cameraView === "sagittal" ? STAGE_SIZE * 0.77 : STAGE_SIZE * 0.9}
                    x2={stageWidth - 16}
                    y2={spec.cameraView === "sagittal" ? STAGE_SIZE * 0.77 : STAGE_SIZE * 0.9}
                    stroke="rgba(148,163,184,0.35)"
                    strokeWidth="3"
                    strokeLinecap="round"
                  />
                </>
              )}

              {activeEdges.map(([aIdx, bIdx]) => {
                const a = landmarks[aIdx];
                const b = landmarks[bIdx];
                if (!a || !b) return null;
                const pA = toStage(a);
                const pB = toStage(b);
                return (
                  <line
                    key={`${aIdx}-${bIdx}`}
                    x1={pA.x}
                    y1={pA.y}
                    x2={pB.x}
                    y2={pB.y}
                    stroke={hasWarning ? "#fbbf24" : "#34d399"}
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                );
              })}

              {activeNose && (
                <circle
                  cx={toStage(activeNose).x}
                  cy={toStage(activeNose).y}
                  r="14"
                  fill="rgba(30,41,59,0.9)"
                  stroke={hasWarning ? "#fbbf24" : "#94a3b8"}
                  strokeWidth="2.5"
                />
              )}

              {kneeHighlightIndices.map((idx) => {
                const lm = landmarks[idx];
                if (!lm) return null;
                const pt = toStage(lm);
                return (
                  <circle
                    key={`knee-${idx}`}
                    cx={pt.x}
                    cy={pt.y}
                    r="10"
                    fill={hasWarning ? "#f59e0b" : "#10b981"}
                    stroke="#f8fafc"
                    strokeWidth="3"
                  />
                );
              })}

              <g transform="translate(12, 12)">
                <rect
                  width="110"
                  height="28"
                  rx="8"
                  fill="rgba(15,23,42,0.85)"
                  stroke={hasWarning ? "#f59e0b" : "#10b981"}
                  strokeWidth="1.5"
                />
                <text
                  x="55"
                  y="19"
                  textAnchor="middle"
                  fill="#f8fafc"
                  fontSize="14"
                  fontWeight="800"
                >
                  {`${coachState.currentAngleDeg.toFixed(0)}°`}
                </text>
              </g>
            </svg>

            {source === "webcam" && !webcamActive && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900/95 p-6 text-center">
                {webcamLoading ? (
                  <>
                    <Loader2 className="h-9 w-9 animate-spin text-teal-400" />
                    <span className="text-base font-semibold text-slate-100">
                      {strings.detectingPose}
                    </span>
                  </>
                ) : (
                  <>
                    <Camera className="h-10 w-10 text-teal-400" />
                    <p className="max-w-sm text-base text-slate-200">
                      {spec.cameraView === "anterior"
                        ? strings.patientOrientationAnterior
                        : strings.patientOrientationSagittal}
                    </p>
                  </>
                )}
              </div>
            )}

            {source === "webcam" && webcamActive && (
              <span className="absolute right-3 top-3 inline-flex items-center gap-2 rounded-full bg-slate-900/85 px-3 py-1.5 text-xs font-bold text-teal-300">
                <span
                  className={`h-2.5 w-2.5 rounded-full ${
                    webcamPoseFound ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
                {webcamPoseFound ? strings.webcamTrackingBadge : strings.webcamNoPose}
              </span>
            )}
          </div>

          <p className="text-sm font-medium text-slate-600 dark:text-slate-300">
            {language === "th" ? spec.dosage_th : spec.dosage_en}
          </p>
        </div>

        {/* Senior-friendly giant counters & controls */}
        <div className="flex flex-col gap-4 lg:col-span-6">
          <div className="rounded-2xl border-2 border-slate-200 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-800/50">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-base font-bold text-slate-700 dark:text-slate-200">
                {strings.coachRepsProgress}
              </span>
              <span className="tabular-nums-clinical text-lg font-bold text-teal-700 dark:text-teal-300">
                {progressPct}%
              </span>
            </div>
            <div
              data-testid="coach-rep-counter"
              className="tabular-nums-clinical mt-2 flex items-baseline gap-2"
            >
              <span className="text-5xl font-extrabold text-slate-900 sm:text-6xl dark:text-white">
                {coachState.reps}
              </span>
              <span className="text-2xl font-bold text-slate-500 dark:text-slate-400">
                / {coachState.targetReps}
              </span>
            </div>
            <div className="mt-3 h-4 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                className="h-full rounded-full bg-teal-600 transition-all dark:bg-teal-400"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {/* 3 readable stat cards */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-center dark:border-slate-700 dark:bg-slate-900/60">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {strings.coachFormScore}
              </div>
              <div
                data-testid="coach-form-score"
                className={`tabular-nums-clinical mt-1 text-2xl font-extrabold sm:text-3xl ${
                  coachState.form_score_pct >= 80
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-amber-600 dark:text-amber-400"
                }`}
              >
                {coachState.form_score_pct}%
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-center dark:border-slate-700 dark:bg-slate-900/60">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {strings.coachPeakAngle}
              </div>
              <div className="tabular-nums-clinical mt-1 text-2xl font-extrabold text-slate-900 sm:text-3xl dark:text-slate-100">
                {`${coachState.peakAngleDeg.toFixed(0)}°`}
              </div>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-3.5 text-center dark:border-slate-700 dark:bg-slate-900/60">
              <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
                {strings.coachWarningsCount}
              </div>
              <div
                className={`tabular-nums-clinical mt-1 text-2xl font-extrabold sm:text-3xl ${
                  summary.totalWarnings > 0
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {summary.totalWarnings}
              </div>
            </div>
          </div>

          {errorText && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-300 bg-rose-50 p-3 text-sm font-semibold text-rose-800 dark:border-rose-700/60 dark:bg-rose-950/40 dark:text-rose-200"
            >
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
              <span>{errorText}</span>
            </div>
          )}

          {/* Touch-friendly >=52px action controls */}
          <div className="grid gap-2.5 sm:grid-cols-2">
            <button
              type="button"
              id="btn-coach-toggle"
              onClick={handleToggleRun}
              className={`inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl px-5 text-base font-extrabold text-white shadow-sm transition-colors ${
                isRunning || webcamActive
                  ? "bg-amber-600 hover:bg-amber-500"
                  : "bg-teal-600 hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              }`}
            >
              {isRunning || webcamActive ? (
                <>
                  {source === "webcam" ? (
                    <CameraOff className="h-5 w-5" />
                  ) : (
                    <Pause className="h-5 w-5" />
                  )}
                  {strings.coachPause}
                </>
              ) : (
                <>
                  <Play className="h-5 w-5" />
                  {strings.coachStart}
                </>
              )}
            </button>

            <button
              type="button"
              id="btn-coach-reset"
              onClick={() => resetSet()}
              className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border-2 border-slate-300 bg-white px-5 text-base font-extrabold text-slate-800 hover:bg-slate-100 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              <RotateCcw className="h-5 w-5" />
              {strings.coachReset}
            </button>
          </div>

          {/* Inject Form Error toggle */}
          {source === "sim" && (
            <button
              type="button"
              id="btn-coach-inject-error"
              aria-pressed={injectError}
              onClick={handleToggleInjectError}
              className={`inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 px-5 text-base font-extrabold transition-colors ${
                injectError
                  ? "border-amber-500 bg-amber-500 text-slate-950 hover:bg-amber-400"
                  : "border-emerald-400 bg-emerald-50 text-emerald-900 hover:bg-emerald-100 dark:border-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-950/70"
              }`}
            >
              {injectError ? (
                <AlertTriangle className="h-5 w-5" />
              ) : (
                <CheckCircle2 className="h-5 w-5" />
              )}
              {injectError ? strings.coachInjectError : strings.coachNormalForm}
            </button>
          )}

          {/* Session Quality Summary card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900/60">
            <p className="text-sm font-semibold leading-relaxed text-slate-800 dark:text-slate-100">
              {language === "th" ? summary.summary_th : summary.summary_en}
            </p>
            {nonZeroWarnings.length > 0 && (
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {nonZeroWarnings.map(([code, count]) => (
                  <span
                    key={code}
                    className="rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200"
                  >
                    {code.replace(/_/g, " ")}: {count}
                  </span>
                ))}
              </div>
            )}
            <button
              type="button"
              id="btn-coach-copy-summary"
              onClick={() => void handleCopySummary()}
              className="mt-3 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl border-2 border-teal-600 bg-teal-50 px-4 text-base font-extrabold text-teal-900 transition-colors hover:bg-teal-100 dark:border-teal-400 dark:bg-teal-950/40 dark:text-teal-200 dark:hover:bg-teal-950/70"
            >
              {copied ? (
                <Check className="h-5 w-5" />
              ) : (
                <ClipboardCopy className="h-5 w-5" />
              )}
              {copied ? strings.copiedJson : strings.coachCopySummary}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
