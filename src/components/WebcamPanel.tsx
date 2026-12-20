import React, { useCallback, useEffect, useRef, useState } from "react";
import { Camera, CameraOff, CircleDot, Loader2, AlertTriangle } from "lucide-react";
import {
  POSE_LANDMARK_INDEX,
  type NormalizedLandmark,
  type PatientSex,
  type ViewPlane,
} from "../biomechanics/kneeAlignment";
import {
  PoseServiceError,
  detectPoseFromVideoFrame,
  getPoseLandmarker,
  mapCameraError,
} from "../mediapipe/poseService";
import type { UIStrings } from "../i18n/translations";

interface WebcamPanelProps {
  patientSex: PatientSex;
  viewPlane: ViewPlane;
  strings: UIStrings;
  onCaptureSnapshot: (payload: {
    imageDataUrl: string;
    landmarks: NormalizedLandmark[];
    aspectRatio: number;
  }) => void;
  onLiveLandmarks: (landmarks: NormalizedLandmark[] | null, aspectRatio: number) => void;
}

const LOWER_BODY_CONNECTIONS: ReadonlyArray<[number, number]> = [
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

export const WebcamPanel: React.FC<WebcamPanelProps> = ({
  strings,
  onCaptureSnapshot,
  onLiveLandmarks,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const latestLandmarksRef = useRef<NormalizedLandmark[] | null>(null);

  const [isActive, setIsActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [delegate, setDelegate] = useState<"GPU" | "CPU" | null>(null);
  const [poseFound, setPoseFound] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const stopCamera = useCallback(() => {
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
    setIsActive(false);
    setPoseFound(false);
    onLiveLandmarks(null, 4 / 3);
  }, [onLiveLandmarks]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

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

    // Dashed mechanical axis lines
    ctx.save();
    ctx.setLineDash([6, 5]);
    ctx.strokeStyle = "rgba(20, 184, 166, 0.85)";
    ctx.lineWidth = 2;
    for (const [hipIdx, ankleIdx] of [
      [POSE_LANDMARK_INDEX.RIGHT_HIP, POSE_LANDMARK_INDEX.RIGHT_ANKLE],
      [POSE_LANDMARK_INDEX.LEFT_HIP, POSE_LANDMARK_INDEX.LEFT_ANKLE],
    ]) {
      const h = landmarks[hipIdx];
      const a = landmarks[ankleIdx];
      ctx.beginPath();
      ctx.moveTo(h.x * width, h.y * height);
      ctx.lineTo(a.x * width, a.y * height);
      ctx.stroke();
    }
    ctx.restore();

    // Solid skeleton lines
    ctx.strokeStyle = "#14b8a6";
    ctx.lineWidth = 4;
    ctx.lineCap = "round";
    for (const [i, j] of LOWER_BODY_CONNECTIONS) {
      const a = landmarks[i];
      const b = landmarks[j];
      ctx.beginPath();
      ctx.moveTo(a.x * width, a.y * height);
      ctx.lineTo(b.x * width, b.y * height);
      ctx.stroke();
    }

    // Joint circles
    const keyIndices = [
      POSE_LANDMARK_INDEX.RIGHT_HIP,
      POSE_LANDMARK_INDEX.LEFT_HIP,
      POSE_LANDMARK_INDEX.RIGHT_KNEE,
      POSE_LANDMARK_INDEX.LEFT_KNEE,
      POSE_LANDMARK_INDEX.RIGHT_ANKLE,
      POSE_LANDMARK_INDEX.LEFT_ANKLE,
    ];
    for (const idx of keyIndices) {
      const lm = landmarks[idx];
      ctx.beginPath();
      ctx.arc(lm.x * width, lm.y * height, 6.5, 0, Math.PI * 2);
      ctx.fillStyle = "#ffffff";
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#0d9488";
      ctx.stroke();
    }
  }, []);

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

  const startCamera = useCallback(async () => {
    setErrorText(null);
    setIsLoading(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new PoseServiceError(
          "CAMERA_UNAVAILABLE",
          strings.errCameraUnavailable
        );
      }

      const stream = await navigator.mediaDevices
        .getUserMedia({
          video: {
            facingMode: "environment",
            width: { ideal: 960 },
            height: { ideal: 720 },
          },
          audio: false,
        })
        .catch((err) => {
          throw mapCameraError(err);
        });

      const { instance, delegate: activeDelegate } = await getPoseLandmarker(
        "VIDEO"
      );
      setDelegate(activeDelegate);
      streamRef.current = stream;

      const video = videoRef.current;
      if (!video) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      video.srcObject = stream;
      await video.play();
      setIsActive(true);
      setIsLoading(false);

      const loop = () => {
        const currentVideo = videoRef.current;
        if (!currentVideo || !streamRef.current) return;

        if (
          currentVideo.readyState >= 2 &&
          currentVideo.currentTime !== lastVideoTimeRef.current
        ) {
          lastVideoTimeRef.current = currentVideo.currentTime;
          const summary = detectPoseFromVideoFrame(
            instance,
            currentVideo,
            performance.now(),
            activeDelegate
          );
          if (summary) {
            latestLandmarksRef.current = summary.landmarks;
            setPoseFound(true);
            drawOverlay(summary.landmarks);
            const ar =
              currentVideo.videoWidth && currentVideo.videoHeight
                ? currentVideo.videoWidth / currentVideo.videoHeight
                : 4 / 3;
            onLiveLandmarks(summary.landmarks, ar);
          } else {
            latestLandmarksRef.current = null;
            setPoseFound(false);
            drawOverlay(null);
          }
        }

        rafRef.current = requestAnimationFrame(loop);
      };
      rafRef.current = requestAnimationFrame(loop);
    } catch (err) {
      stopCamera();
      setIsLoading(false);
      if (err instanceof PoseServiceError) {
        setErrorText(mapPoseError(err));
      } else {
        setErrorText(strings.errCameraUnavailable);
      }
    }
  }, [drawOverlay, mapPoseError, onLiveLandmarks, stopCamera, strings.errCameraUnavailable]);

  const handleCapture = useCallback(() => {
    const video = videoRef.current;
    const lms = latestLandmarksRef.current;
    if (!video || !lms) {
      setErrorText(strings.errNoPose);
      return;
    }
    const snap = document.createElement("canvas");
    snap.width = video.videoWidth || 640;
    snap.height = video.videoHeight || 480;
    const ctx = snap.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, snap.width, snap.height);
    const dataUrl = snap.toDataURL("image/jpeg", 0.92);
    const ar = snap.width / snap.height;
    stopCamera();
    onCaptureSnapshot({
      imageDataUrl: dataUrl,
      landmarks: lms.map((lm) => ({ ...lm })),
      aspectRatio: ar,
    });
  }, [onCaptureSnapshot, stopCamera, strings.errNoPose]);

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-950 dark:border-slate-700">
        <div className="relative aspect-[4/3] w-full">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`h-full w-full object-cover ${isActive ? "block" : "hidden"}`}
          />
          <canvas
            ref={canvasRef}
            className={`pointer-events-none absolute inset-0 h-full w-full object-cover ${isActive ? "block" : "hidden"}`}
          />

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
              <button
                type="button"
                id="btn-webcam-start"
                onClick={startCamera}
                disabled={isLoading}
                className="mt-1 inline-flex items-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-500 disabled:opacity-60"
              >
                <Camera className="h-4 w-4" />
                {strings.webcamStart}
              </button>
            </div>
          )}

          {isActive && (
            <div className="pointer-events-none absolute left-3 right-3 top-3 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/80 px-2.5 py-1 text-xs font-semibold text-emerald-300 backdrop-blur">
                <CircleDot className="h-3.5 w-3.5" />
                {poseFound ? strings.webcamTrackingBadge : strings.webcamNoPose}
              </span>
              {delegate && (
                <span className="rounded-full bg-slate-900/80 px-2.5 py-1 text-[11px] font-medium text-slate-200 backdrop-blur">
                  {`${strings.webcamDelegateBadge}: ${delegate}`}
                </span>
              )}
            </div>
          )}
        </div>
      </div>

      {isActive && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="btn-webcam-capture"
            onClick={handleCapture}
            disabled={!poseFound}
            className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Camera className="h-4 w-4" />
            {strings.webcamCapture}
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
