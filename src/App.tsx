import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Camera,
  Compass,
  Crosshair,
  Dumbbell,
  Eye,
  ImageUp,
  Loader2,
  Monitor,
  Moon,
  RotateCcw,
  Ruler,
  ShieldCheck,
  ShieldOff,
  Sparkles,
  Sun,
  Timer,
  Upload,
} from "lucide-react";
import {
  analyzeLowerLimbAlignment,
  type LegSide,
  type ManualCalibrationPins,
  type NormalizedLandmark,
  type PatientSex,
  type Point2D,
  type ViewPlane,
} from "./biomechanics/kneeAlignment";
import {
  SAMPLE_PRESETS,
  cloneLandmarks,
  type PresetId,
} from "./data/presets";
import {
  deleteVisitSnapshot,
  loadVisitHistory,
  saveVisitSnapshot,
  type SavedVisitSnapshot,
} from "./data/visitHistory";
import {
  STRINGS,
  type AppLanguage,
  type AppSuiteTab,
  type InputMode,
  type ThemeMode,
} from "./i18n/translations";
import {
  PoseServiceError,
  detectPoseFromImage,
  disposePoseLandmarkers,
} from "./mediapipe/poseService";
import {
  PoseStageOverlay,
  type CalibrationPinKey,
} from "./components/PoseStageOverlay";
import {
  ResultsPanel,
  type ResultsPanelCombinedSession,
} from "./components/ResultsPanel";
import { WebcamPanel } from "./components/WebcamPanel";
import { RomGoniometerPanel } from "./components/RomGoniometerPanel";
import { DynamicTestsPanel } from "./components/DynamicTestsPanel";
import { ExerciseCoachPanel } from "./components/ExerciseCoachPanel";

const THEME_STORAGE_KEY = "bodypose-theme";

function readInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark" || saved === "system") {
      return saved;
    }
  } catch {
    // Ignore storage access failures.
  }
  return "system";
}

function applyThemeClass(mode: ThemeMode): void {
  const prefersDark =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  const shouldDark = mode === "dark" || (mode === "system" && prefersDark);
  document.documentElement.classList.toggle("dark", shouldDark);
}

export function App() {
  const [language, setLanguage] = useState<AppLanguage>("en");
  const [themeMode, setThemeMode] = useState<ThemeMode>(readInitialTheme);
  const [patientSex, setPatientSex] = useState<PatientSex>("male");
  const [activeSuiteTab, setActiveSuiteTab] = useState<AppSuiteTab>("alignment");
  const [inputMode, setInputMode] = useState<InputMode>("preset");

  // Preset mode state
  const [activePresetId, setActivePresetId] = useState<PresetId>("varus");
  const [presetLandmarks, setPresetLandmarks] = useState<NormalizedLandmark[]>(() =>
    cloneLandmarks(SAMPLE_PRESETS[1].landmarks)
  );
  const [presetCalibration, setPresetCalibration] =
    useState<ManualCalibrationPins>({});

  // Upload mode state
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [uploadedAspectRatio, setUploadedAspectRatio] = useState<number>(3 / 4);
  const [uploadedOriginalLandmarks, setUploadedOriginalLandmarks] = useState<
    NormalizedLandmark[] | null
  >(null);
  const [uploadedLandmarks, setUploadedLandmarks] = useState<
    NormalizedLandmark[] | null
  >(null);
  const [uploadedCalibration, setUploadedCalibration] =
    useState<ManualCalibrationPins>({});
  const [uploadViewPlane, setUploadViewPlane] = useState<ViewPlane>("anterior");
  const [isDetectingUpload, setIsDetectingUpload] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadLowVis, setUploadLowVis] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Webcam mode state
  const [webcamViewPlane, setWebcamViewPlane] = useState<ViewPlane>("anterior");
  const [webcamLiveLandmarks, setWebcamLiveLandmarks] = useState<
    NormalizedLandmark[] | null
  >(null);
  const [webcamLiveAspect, setWebcamLiveAspect] = useState<number>(4 / 3);
  const [snapshotUrl, setSnapshotUrl] = useState<string | null>(null);
  const [snapshotAspect, setSnapshotAspect] = useState<number>(4 / 3);
  const [snapshotOriginalLandmarks, setSnapshotOriginalLandmarks] = useState<
    NormalizedLandmark[] | null
  >(null);
  const [snapshotLandmarks, setSnapshotLandmarks] = useState<
    NormalizedLandmark[] | null
  >(null);
  const [snapshotCalibration, setSnapshotCalibration] =
    useState<ManualCalibrationPins>({});

  // Overlay & privacy toggles
  const [calibrationEnabled, setCalibrationEnabled] = useState(false);
  const [showAngleArcs, setShowAngleArcs] = useState(true);
  const [showSkeleton, setShowSkeleton] = useState(true);
  const [sagittalSide, setSagittalSide] = useState<LegSide | "auto">("auto");
  const [faceBlurEnabled, setFaceBlurEnabled] = useState(true);

  // Multi-view session state
  const [combinedSession, setCombinedSession] =
    useState<ResultsPanelCombinedSession>({});

  // Visit history & ghost overlay comparison state
  const [visits, setVisits] = useState<SavedVisitSnapshot[]>(() =>
    loadVisitHistory()
  );
  const [compareVisitId, setCompareVisitId] = useState<string | null>(null);
  const [showGhostOverlay, setShowGhostOverlay] = useState(true);

  const strings = STRINGS[language];

  useEffect(() => {
    document.documentElement.lang = language;
    document.title = strings.appTitle;
  }, [language, strings.appTitle]);

  useEffect(() => {
    applyThemeClass(themeMode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, themeMode);
    } catch {
      // Ignore storage errors.
    }
    if (themeMode !== "system" || typeof window.matchMedia !== "function") {
      return;
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const listener = () => applyThemeClass("system");
    mq.addEventListener("change", listener);
    return () => mq.removeEventListener("change", listener);
  }, [themeMode]);

  useEffect(() => {
    return () => {
      disposePoseLandmarkers();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (uploadedImageUrl) {
        URL.revokeObjectURL(uploadedImageUrl);
      }
    };
  }, [uploadedImageUrl]);

  const activePreset = useMemo(
    () =>
      SAMPLE_PRESETS.find((p) => p.id === activePresetId) ?? SAMPLE_PRESETS[0],
    [activePresetId]
  );

  const handleSelectPreset = useCallback((id: PresetId) => {
    const preset = SAMPLE_PRESETS.find((p) => p.id === id);
    if (!preset) return;
    setActivePresetId(id);
    setPresetLandmarks(cloneLandmarks(preset.landmarks));
    setPresetCalibration({});
    setSagittalSide("auto");
    if (preset.viewPlane === "sagittal") {
      setCalibrationEnabled(false);
    }
  }, []);

  const handleUploadFile = useCallback(
    async (file: File | undefined | null) => {
      if (!file) return;
      setUploadError(null);
      setUploadLowVis(false);
      setIsDetectingUpload(true);
      setUploadedCalibration({});
      setSagittalSide("auto");

      const nextUrl = URL.createObjectURL(file);
      setUploadedImageUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });

      try {
        const img = new Image();
        img.decoding = "async";
        img.src = nextUrl;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error("Image decode error"));
        });
        const ar =
          img.naturalWidth && img.naturalHeight
            ? img.naturalWidth / img.naturalHeight
            : 3 / 4;
        setUploadedAspectRatio(ar);

        const summary = await detectPoseFromImage(img);
        setUploadedOriginalLandmarks(cloneLandmarks(summary.landmarks));
        setUploadedLandmarks(cloneLandmarks(summary.landmarks));
        setUploadLowVis(!summary.lowerBodyVisible);
      } catch (err) {
        setUploadedOriginalLandmarks(null);
        setUploadedLandmarks(null);
        if (err instanceof PoseServiceError) {
          switch (err.code) {
            case "MODEL_LOAD_FAILED":
              setUploadError(strings.errModelLoad);
              break;
            case "NO_POSE_DETECTED":
              setUploadError(strings.errNoPose);
              break;
            default:
              setUploadError(strings.errDetectionFailed);
          }
        } else {
          setUploadError(strings.errDetectionFailed);
        }
      } finally {
        setIsDetectingUpload(false);
      }
    },
    [strings.errDetectionFailed, strings.errModelLoad, strings.errNoPose]
  );

  const handleCaptureSnapshot = useCallback(
    (payload: {
      imageDataUrl: string;
      landmarks: NormalizedLandmark[];
      aspectRatio: number;
    }) => {
      setSnapshotUrl(payload.imageDataUrl);
      setSnapshotOriginalLandmarks(cloneLandmarks(payload.landmarks));
      setSnapshotLandmarks(cloneLandmarks(payload.landmarks));
      setSnapshotAspect(payload.aspectRatio);
      setSnapshotCalibration({});
    },
    []
  );

  const handleLiveLandmarks = useCallback(
    (landmarks: NormalizedLandmark[] | null, aspectRatio: number) => {
      setWebcamLiveLandmarks(landmarks);
      setWebcamLiveAspect(aspectRatio);
    },
    []
  );

  // Determine active landmarks, plane, aspect ratio, and calibration for ResultsPanel & Stage
  const activeState = useMemo(() => {
    if (inputMode === "upload") {
      return {
        viewPlane: uploadViewPlane,
        aspectRatio: uploadedAspectRatio,
        landmarks: uploadedLandmarks ?? activePreset.landmarks,
        hasRealLandmarks: uploadedLandmarks !== null,
        calibration: uploadedCalibration,
        backgroundImageUrl: uploadedImageUrl,
        showAnatomySilhouette: false,
      };
    }
    if (inputMode === "webcam") {
      if (snapshotUrl && snapshotLandmarks) {
        return {
          viewPlane: webcamViewPlane,
          aspectRatio: snapshotAspect,
          landmarks: snapshotLandmarks,
          hasRealLandmarks: true,
          calibration: snapshotCalibration,
          backgroundImageUrl: snapshotUrl,
          showAnatomySilhouette: false,
        };
      }
      return {
        viewPlane: webcamViewPlane,
        aspectRatio: webcamLiveAspect,
        landmarks: webcamLiveLandmarks ?? activePreset.landmarks,
        hasRealLandmarks: webcamLiveLandmarks !== null,
        calibration: {},
        backgroundImageUrl: null,
        showAnatomySilhouette: false,
      };
    }
    return {
      viewPlane: activePreset.viewPlane,
      aspectRatio: activePreset.aspectRatio,
      landmarks: presetLandmarks,
      hasRealLandmarks: true,
      calibration: presetCalibration,
      backgroundImageUrl: null,
      showAnatomySilhouette: true,
    };
  }, [
    inputMode,
    uploadViewPlane,
    uploadedAspectRatio,
    uploadedLandmarks,
    uploadedCalibration,
    uploadedImageUrl,
    snapshotUrl,
    snapshotLandmarks,
    snapshotAspect,
    snapshotCalibration,
    webcamViewPlane,
    webcamLiveAspect,
    webcamLiveLandmarks,
    activePreset,
    presetLandmarks,
    presetCalibration,
  ]);

  const analysis = useMemo(
    () =>
      analyzeLowerLimbAlignment({
        landmarks: activeState.landmarks,
        calibration: activeState.calibration,
        patientSex,
        viewPlane: activeState.viewPlane,
        aspectRatio: activeState.aspectRatio,
        sagittalSide,
      }),
    [
      activeState.landmarks,
      activeState.calibration,
      activeState.viewPlane,
      activeState.aspectRatio,
      patientSex,
      sagittalSide,
    ]
  );

  const selectedVisit = useMemo(
    () => visits.find((v) => v.id === compareVisitId) ?? null,
    [visits, compareVisitId]
  );

  const ghostLandmarks = useMemo(() => {
    if (
      !showGhostOverlay ||
      !selectedVisit ||
      selectedVisit.viewPlane !== activeState.viewPlane
    ) {
      return null;
    }
    return selectedVisit.landmarks;
  }, [showGhostOverlay, selectedVisit, activeState.viewPlane]);

  const hasRomAttached =
    combinedSession.aromFlexDeg != null ||
    combinedSession.promFlexDeg != null ||
    combinedSession.extensionLagDeg != null;

  const hasFunctionalAttached = Boolean(
    combinedSession.functionalSummary &&
      Object.keys(combinedSession.functionalSummary).length > 0
  );

  const alignmentSessionBadgeCount =
    (hasRomAttached ? 1 : 0) + (hasFunctionalAttached ? 1 : 0);

  const handleSaveViewToSession = useCallback(
    (plane: "anterior" | "sagittal") => {
      setCombinedSession((prev) =>
        plane === "anterior"
          ? { ...prev, anteriorResult: analysis }
          : { ...prev, sagittalResult: analysis }
      );
    },
    [analysis]
  );

  const handleRecordRom = useCallback(
    (payload: {
      aromFlexDeg?: number;
      promFlexDeg?: number;
      extensionLagDeg?: number;
    }) => {
      setCombinedSession((prev) => ({
        ...prev,
        ...(payload.aromFlexDeg !== undefined
          ? { aromFlexDeg: payload.aromFlexDeg }
          : {}),
        ...(payload.promFlexDeg !== undefined
          ? { promFlexDeg: payload.promFlexDeg }
          : {}),
        ...(payload.extensionLagDeg !== undefined
          ? { extensionLagDeg: payload.extensionLagDeg }
          : {}),
      }));
    },
    []
  );

  const handleAttachFunctionalSummary = useCallback(
    (summary: Record<string, unknown>) => {
      setCombinedSession((prev) => ({ ...prev, functionalSummary: summary }));
    },
    []
  );

  const handleClearSession = useCallback(() => {
    setCombinedSession({});
  }, []);

  const handleSaveVisit = useCallback(() => {
    const primarySagittal =
      analysis.sagittal.primarySide === "right"
        ? analysis.sagittal.right
        : analysis.sagittal.left;
    const sourceLabel =
      inputMode === "preset"
        ? activePreset.short_en
        : inputMode === "upload"
          ? "Upload Photo"
          : "Webcam Snapshot";
    const viewLabel =
      activeState.viewPlane === "anterior" ? "Anterior" : "Sagittal";
    const nextVisits = saveVisitSnapshot({
      label: `${sourceLabel} (${viewLabel})`,
      viewPlane: activeState.viewPlane,
      patientSex,
      aspectRatio: activeState.aspectRatio,
      primaryDeformity: analysis.primaryDeformity,
      primarySeverity: analysis.primarySeverity,
      coronalRightDeg: analysis.anterior.right.coronal.coronalDeviationDeg,
      coronalLeftDeg: analysis.anterior.left.coronal.coronalDeviationDeg,
      qAngleRightDeg: analysis.anterior.right.qAngle.angleDeg,
      qAngleLeftDeg: analysis.anterior.left.qAngle.angleDeg,
      pelvicTiltDeg: analysis.anterior.pelvicTilt.tiltDeg,
      sagittalExtDeg: primarySagittal.extensionAngleDeg,
      aromFlexDeg: combinedSession.aromFlexDeg ?? undefined,
      promFlexDeg: combinedSession.promFlexDeg ?? undefined,
      landmarks: cloneLandmarks(activeState.landmarks),
    });
    setVisits(nextVisits);
  }, [
    activePreset.short_en,
    activeState.aspectRatio,
    activeState.landmarks,
    activeState.viewPlane,
    analysis,
    combinedSession.aromFlexDeg,
    combinedSession.promFlexDeg,
    inputMode,
    patientSex,
  ]);

  const handleSelectCompareVisit = useCallback((id: string | null) => {
    setCompareVisitId(id);
    if (id) {
      setShowGhostOverlay(true);
    }
  }, []);

  const handleDeleteVisit = useCallback((id: string) => {
    const nextVisits = deleteVisitSnapshot(id);
    setVisits(nextVisits);
    setCompareVisitId((prev) => (prev === id ? null : prev));
  }, []);

  const handleToggleGhostOverlay = useCallback(() => {
    setShowGhostOverlay((prev) => !prev);
  }, []);

  const handleMovePoseLandmark = useCallback(
    (index: number, next: Point2D) => {
      const updater = (prev: NormalizedLandmark[]) =>
        prev.map((lm, i) => (i === index ? { ...lm, x: next.x, y: next.y } : lm));

      if (inputMode === "preset") {
        setPresetLandmarks(updater);
      } else if (inputMode === "upload" && uploadedLandmarks) {
        setUploadedLandmarks((prev) => (prev ? updater(prev) : prev));
      } else if (inputMode === "webcam" && snapshotLandmarks) {
        setSnapshotLandmarks((prev) => (prev ? updater(prev) : prev));
      }
    },
    [inputMode, uploadedLandmarks, snapshotLandmarks]
  );

  const handleMoveCalibrationPin = useCallback(
    (side: LegSide, key: CalibrationPinKey, next: Point2D) => {
      const updater = (prev: ManualCalibrationPins): ManualCalibrationPins => ({
        ...prev,
        [side]: {
          ...prev[side],
          [key]: next,
        },
      });

      if (inputMode === "preset") {
        setPresetCalibration(updater);
      } else if (inputMode === "upload") {
        setUploadedCalibration(updater);
      } else if (inputMode === "webcam" && snapshotUrl) {
        setSnapshotCalibration(updater);
      }
    },
    [inputMode, snapshotUrl]
  );

  const handleResetPins = useCallback(() => {
    if (inputMode === "preset") {
      setPresetLandmarks(cloneLandmarks(activePreset.landmarks));
      setPresetCalibration({});
    } else if (inputMode === "upload") {
      if (uploadedOriginalLandmarks) {
        setUploadedLandmarks(cloneLandmarks(uploadedOriginalLandmarks));
      }
      setUploadedCalibration({});
    } else if (inputMode === "webcam") {
      if (snapshotOriginalLandmarks) {
        setSnapshotLandmarks(cloneLandmarks(snapshotOriginalLandmarks));
      }
      setSnapshotCalibration({});
    }
  }, [
    activePreset.landmarks,
    inputMode,
    uploadedOriginalLandmarks,
    snapshotOriginalLandmarks,
  ]);

  const showStaticOverlay =
    inputMode === "preset" ||
    (inputMode === "upload" && uploadedLandmarks !== null) ||
    (inputMode === "webcam" && snapshotUrl !== null && snapshotLandmarks !== null);

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      {/* Sticky Clinical Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          {/* Brand Title */}
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-600 text-white shadow-sm">
              <Activity className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-bold leading-snug text-slate-900 sm:text-lg dark:text-white">
                {strings.appTitle}
              </h1>
              <p className="text-[11px] leading-snug text-slate-500 sm:text-xs dark:text-slate-400">
                {strings.appSubtitle}
              </p>
            </div>
          </div>

          {/* Controls: Sex Ref, Theme, Language */}
          <div className="no-print flex flex-wrap items-center gap-2">
            {/* Male / Female Reference Toggle */}
            <div
              role="group"
              aria-label={strings.sexLabel}
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
            >
              <button
                type="button"
                id="btn-sex-female"
                onClick={() => setPatientSex("female")}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  patientSex === "female"
                    ? "bg-white text-teal-800 shadow-sm dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                {strings.qRefShortFemale}
              </button>
              <button
                type="button"
                id="btn-sex-male"
                onClick={() => setPatientSex("male")}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  patientSex === "male"
                    ? "bg-white text-teal-800 shadow-sm dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                }`}
              >
                {strings.qRefShortMale}
              </button>
            </div>

            {/* Theme Switcher */}
            <div
              role="group"
              aria-label={strings.themeLabel}
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
            >
              <button
                type="button"
                id="btn-theme-light"
                title={strings.themeLight}
                aria-label={strings.themeLight}
                onClick={() => setThemeMode("light")}
                className={`rounded-md p-1.5 transition ${
                  themeMode === "light"
                    ? "bg-white text-teal-700 shadow-sm dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                <Sun className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                id="btn-theme-dark"
                title={strings.themeDark}
                aria-label={strings.themeDark}
                onClick={() => setThemeMode("dark")}
                className={`rounded-md p-1.5 transition ${
                  themeMode === "dark"
                    ? "bg-white text-teal-700 shadow-sm dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                <Moon className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                id="btn-theme-system"
                title={strings.themeSystem}
                aria-label={strings.themeSystem}
                onClick={() => setThemeMode("system")}
                className={`rounded-md p-1.5 transition ${
                  themeMode === "system"
                    ? "bg-white text-teal-700 shadow-sm dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Language Toggle */}
            <div
              role="group"
              aria-label={strings.langToggleLabel}
              className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
            >
              <button
                type="button"
                id="btn-lang-en"
                onClick={() => setLanguage("en")}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  language === "en"
                    ? "bg-white text-teal-800 shadow-sm dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                id="btn-lang-th"
                onClick={() => setLanguage("th")}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                  language === "th"
                    ? "bg-white text-teal-800 shadow-sm dark:bg-slate-900 dark:text-teal-300"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-300"
                }`}
              >
                TH
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-5">
        {/* Top-Level 4-Mode Clinical Suite Navigation */}
        <nav
          aria-label="Assessment mode"
          className="no-print mb-5 grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs sm:inline-flex sm:flex-wrap sm:gap-2 dark:border-slate-800 dark:bg-slate-900"
        >
          <button
            type="button"
            id="nav-suite-alignment"
            aria-pressed={activeSuiteTab === "alignment"}
            onClick={() => setActiveSuiteTab("alignment")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              activeSuiteTab === "alignment"
                ? "bg-teal-600 text-white shadow-sm"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Compass className="h-4 w-4 shrink-0" />
            <span>{strings.navAlignment}</span>
            {alignmentSessionBadgeCount > 0 && (
              <span
                data-testid="alignment-session-badge"
                className={`inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1.5 text-[10px] font-bold tabular-nums-clinical ${
                  activeSuiteTab === "alignment"
                    ? "bg-white text-teal-800"
                    : "bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200"
                }`}
              >
                {alignmentSessionBadgeCount}
              </span>
            )}
          </button>

          <button
            type="button"
            id="nav-suite-rom"
            aria-pressed={activeSuiteTab === "rom"}
            onClick={() => setActiveSuiteTab("rom")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              activeSuiteTab === "rom"
                ? "bg-teal-600 text-white shadow-sm"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Ruler className="h-4 w-4 shrink-0" />
            <span>{strings.navRom}</span>
          </button>

          <button
            type="button"
            id="nav-suite-dynamic"
            aria-pressed={activeSuiteTab === "dynamic"}
            onClick={() => setActiveSuiteTab("dynamic")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              activeSuiteTab === "dynamic"
                ? "bg-teal-600 text-white shadow-sm"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Timer className="h-4 w-4 shrink-0" />
            <span>{strings.navDynamic}</span>
          </button>

          <button
            type="button"
            id="nav-suite-coach"
            aria-pressed={activeSuiteTab === "coach"}
            onClick={() => setActiveSuiteTab("coach")}
            className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
              activeSuiteTab === "coach"
                ? "bg-teal-600 text-white shadow-sm"
                : "text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            }`}
          >
            <Dumbbell className="h-4 w-4 shrink-0" />
            <span>{strings.navCoach}</span>
          </button>
        </nav>

        {activeSuiteTab === "rom" && (
          <RomGoniometerPanel
            language={language}
            strings={strings}
            recordedAromDeg={combinedSession.aromFlexDeg ?? null}
            recordedPromDeg={combinedSession.promFlexDeg ?? null}
            onRecordRom={handleRecordRom}
          />
        )}

        {activeSuiteTab === "dynamic" && (
          <DynamicTestsPanel
            language={language}
            strings={strings}
            patientSex={patientSex}
            attachedSummary={combinedSession.functionalSummary ?? null}
            onAttachFunctionalSummary={handleAttachFunctionalSummary}
          />
        )}

        {activeSuiteTab === "coach" && (
          <ExerciseCoachPanel language={language} strings={strings} />
        )}

        {activeSuiteTab === "alignment" && (
        <>
        {/* Input Mode Tabs */}
        <div
          role="tablist"
          aria-label="Input mode"
          className="no-print mb-5 grid grid-cols-3 gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs dark:border-slate-800 dark:bg-slate-900 sm:inline-flex sm:gap-2"
        >
          <button
            type="button"
            role="tab"
            id="tab-mode-preset"
            aria-selected={inputMode === "preset"}
            onClick={() => setInputMode("preset")}
            className={`flex flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-center text-[11px] font-semibold leading-tight transition sm:flex-row sm:gap-1.5 sm:px-4 sm:text-sm ${
              inputMode === "preset"
                ? "bg-teal-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <Sparkles className="h-4 w-4 shrink-0" />
            <span>{strings.modePreset}</span>
          </button>
          <button
            type="button"
            role="tab"
            id="tab-mode-upload"
            aria-selected={inputMode === "upload"}
            onClick={() => setInputMode("upload")}
            className={`flex flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-center text-[11px] font-semibold leading-tight transition sm:flex-row sm:gap-1.5 sm:px-4 sm:text-sm ${
              inputMode === "upload"
                ? "bg-teal-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <ImageUp className="h-4 w-4 shrink-0" />
            <span>{strings.modeUpload}</span>
          </button>
          <button
            type="button"
            role="tab"
            id="tab-mode-webcam"
            aria-selected={inputMode === "webcam"}
            onClick={() => setInputMode("webcam")}
            className={`flex flex-col items-center justify-center gap-1 rounded-lg px-1.5 py-2 text-center text-[11px] font-semibold leading-tight transition sm:flex-row sm:gap-1.5 sm:px-4 sm:text-sm ${
              inputMode === "webcam"
                ? "bg-teal-600 text-white shadow-sm"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            <Camera className="h-4 w-4 shrink-0" />
            <span>{strings.modeWebcam}</span>
          </button>
        </div>

        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] lg:items-start">
          {/* LEFT STAGE */}
          <section className="clinical-card space-y-4 p-4 sm:p-5">
            {/* Mode-specific controls */}
            {inputMode === "preset" && (
              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {strings.presetPickerLabel}
                </p>
                <div className="flex flex-wrap gap-2">
                  {SAMPLE_PRESETS.map((preset) => {
                    const selected = preset.id === activePresetId;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        id={`preset-btn-${preset.id}`}
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                          selected
                            ? "border-teal-600 bg-teal-50 text-teal-900 dark:border-teal-400 dark:bg-teal-900/40 dark:text-teal-200"
                            : "border-slate-200 bg-white text-slate-700 hover:border-teal-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                        }`}
                      >
                        {language === "th" ? preset.short_th : preset.short_en}
                      </button>
                    );
                  })}
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {language === "th"
                    ? activePreset.summary_th
                    : activePreset.summary_en}
                </p>
              </div>
            )}

            {inputMode === "upload" && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setUploadViewPlane("anterior")}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                        uploadViewPlane === "anterior"
                          ? "bg-white text-teal-800 shadow-sm dark:bg-slate-900 dark:text-teal-300"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {strings.viewAnterior}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setUploadViewPlane("sagittal");
                        setCalibrationEnabled(false);
                      }}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                        uploadViewPlane === "sagittal"
                          ? "bg-white text-teal-800 shadow-sm dark:bg-slate-900 dark:text-teal-300"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {strings.viewSagittal}
                    </button>
                  </div>

                  {uploadedImageUrl && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Upload className="h-3.5 w-3.5" />
                      {strings.uploadReplace}
                    </button>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    void handleUploadFile(f);
                    e.target.value = "";
                  }}
                />

                {!uploadedImageUrl && (
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setIsDragOver(true);
                    }}
                    onDragLeave={() => setIsDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setIsDragOver(false);
                      void handleUploadFile(e.dataTransfer.files?.[0]);
                    }}
                    className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed p-8 text-center transition ${
                      isDragOver
                        ? "border-teal-500 bg-teal-50 dark:bg-teal-950/30"
                        : "border-slate-300 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/40"
                    }`}
                  >
                    <Upload className="h-8 w-8 text-teal-600 dark:text-teal-400" />
                    <h3 className="mt-3 text-sm font-bold text-slate-900 dark:text-white">
                      {strings.uploadTitle}
                    </h3>
                    <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                      {strings.uploadSubtitle}
                    </p>
                    <button
                      type="button"
                      id="btn-upload-photo"
                      onClick={() => fileInputRef.current?.click()}
                      className="mt-4 inline-flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-teal-700"
                    >
                      <ImageUp className="h-4 w-4" />
                      {strings.uploadButton}
                    </button>
                  </div>
                )}

                {isDetectingUpload && (
                  <div className="flex items-center gap-2 rounded-xl border border-teal-200 bg-teal-50 p-3 text-xs font-medium text-teal-900 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-200">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{strings.detectingPose}</span>
                  </div>
                )}

                {uploadError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{uploadError}</span>
                  </div>
                )}

                {uploadLowVis && !uploadError && (
                  <div className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{strings.lowVisibilityWarning}</span>
                  </div>
                )}
              </div>
            )}

            {inputMode === "webcam" && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setWebcamViewPlane("anterior")}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                        webcamViewPlane === "anterior"
                          ? "bg-white text-teal-800 shadow-sm dark:bg-slate-900 dark:text-teal-300"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {strings.viewAnterior}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setWebcamViewPlane("sagittal");
                        setCalibrationEnabled(false);
                      }}
                      className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                        webcamViewPlane === "sagittal"
                          ? "bg-white text-teal-800 shadow-sm dark:bg-slate-900 dark:text-teal-300"
                          : "text-slate-600 dark:text-slate-300"
                      }`}
                    >
                      {strings.viewSagittal}
                    </button>
                  </div>

                  {snapshotUrl && (
                    <button
                      type="button"
                      id="btn-webcam-resume"
                      onClick={() => {
                        setSnapshotUrl(null);
                        setSnapshotOriginalLandmarks(null);
                        setSnapshotLandmarks(null);
                        setSnapshotCalibration({});
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      {strings.webcamResume}
                    </button>
                  )}
                </div>

                {!snapshotUrl && (
                  <WebcamPanel
                    patientSex={patientSex}
                    viewPlane={webcamViewPlane}
                    strings={strings}
                    language={language}
                    faceBlurEnabled={faceBlurEnabled}
                    onCaptureSnapshot={handleCaptureSnapshot}
                    onLiveLandmarks={handleLiveLandmarks}
                  />
                )}
              </div>
            )}

            {/* Interactive SVG Alignment Stage (Presets / Uploaded Photo / Captured Snapshot) */}
            {showStaticOverlay && (
              <>
                <PoseStageOverlay
                  landmarks={activeState.landmarks}
                  analysis={analysis}
                  aspectRatio={activeState.aspectRatio}
                  backgroundImageUrl={activeState.backgroundImageUrl}
                  showAnatomySilhouette={activeState.showAnatomySilhouette}
                  showSkeleton={showSkeleton}
                  showAngleArcs={showAngleArcs}
                  calibrationEnabled={
                    calibrationEnabled && activeState.viewPlane === "anterior"
                  }
                  calibration={activeState.calibration}
                  strings={strings}
                  faceBlurEnabled={faceBlurEnabled}
                  ghostLandmarks={ghostLandmarks}
                  sagittalSide={sagittalSide}
                  onChangeSagittalSide={setSagittalSide}
                  onMovePoseLandmark={handleMovePoseLandmark}
                  onMoveCalibrationPin={handleMoveCalibrationPin}
                />

                {/* Stage Action Toolbar */}
                <div className="no-print flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    {activeState.viewPlane === "anterior" && (
                      <button
                        type="button"
                        id="btn-toggle-calibration"
                        onClick={() => setCalibrationEnabled((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                          calibrationEnabled
                            ? "border-amber-500 bg-amber-50 text-amber-900 dark:border-amber-400 dark:bg-amber-950/50 dark:text-amber-200"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                        }`}
                      >
                        <Crosshair className="h-3.5 w-3.5" />
                        {calibrationEnabled
                          ? strings.btnDisableCalibration
                          : strings.btnEnableCalibration}
                      </button>
                    )}

                    <button
                      type="button"
                      id="btn-reset-pins"
                      onClick={handleResetPins}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {strings.btnResetPins}
                    </button>

                    {(inputMode === "upload" ||
                      inputMode === "webcam" ||
                      activeState.backgroundImageUrl !== null) && (
                      <button
                        type="button"
                        id="btn-toggle-face-blur"
                        aria-pressed={faceBlurEnabled}
                        onClick={() => setFaceBlurEnabled((v) => !v)}
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                          faceBlurEnabled
                            ? "border-teal-600 bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-200"
                            : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {faceBlurEnabled ? (
                          <ShieldCheck className="h-3.5 w-3.5" />
                        ) : (
                          <ShieldOff className="h-3.5 w-3.5" />
                        )}
                        {faceBlurEnabled
                          ? strings.btnFaceBlurOn
                          : strings.btnFaceBlurOff}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowAngleArcs((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        showAngleArcs
                          ? "bg-teal-50 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200"
                          : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {strings.btnShowArcs}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSkeleton((v) => !v)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                        showSkeleton
                          ? "bg-teal-50 text-teal-800 dark:bg-teal-900/40 dark:text-teal-200"
                          : "text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                      }`}
                    >
                      <Eye className="h-3.5 w-3.5" />
                      {strings.btnShowSkeleton}
                    </button>
                  </div>
                </div>
              </>
            )}
          </section>

          {/* RIGHT CLINICAL RESULTS PANEL */}
          <ResultsPanel
            analysis={analysis}
            language={language}
            strings={strings}
            hasActivePose={activeState.hasRealLandmarks}
            combinedSession={combinedSession}
            onSaveViewToSession={handleSaveViewToSession}
            onClearSession={handleClearSession}
            visits={visits}
            compareVisitId={compareVisitId}
            onSaveVisit={handleSaveVisit}
            onSelectCompareVisit={handleSelectCompareVisit}
            onDeleteVisit={handleDeleteVisit}
            showGhostOverlay={showGhostOverlay}
            onToggleGhostOverlay={handleToggleGhostOverlay}
          />
        </div>
        </>
        )}
      </main>
    </div>
  );
}

export default App;
