import React, { useCallback, useRef, useState } from "react";
import {
  POSE_LANDMARK_INDEX,
  extractFacePrivacyRegion,
  type AlignmentAnalysisResult,
  type BonyLandmarkSet,
  type LegSide,
  type ManualCalibrationPins,
  type NormalizedLandmark,
  type Point2D,
} from "../biomechanics/kneeAlignment";
import type { UIStrings } from "../i18n/translations";

export type CalibrationPinKey = keyof BonyLandmarkSet;

interface PoseStageOverlayProps {
  landmarks: readonly NormalizedLandmark[];
  analysis: AlignmentAnalysisResult;
  aspectRatio: number;
  backgroundImageUrl?: string | null;
  showAnatomySilhouette: boolean;
  showSkeleton: boolean;
  showAngleArcs: boolean;
  calibrationEnabled: boolean;
  calibration: ManualCalibrationPins;
  strings: UIStrings;
  faceBlurEnabled?: boolean;
  ghostLandmarks?: readonly NormalizedLandmark[] | null;
  sagittalSide?: LegSide | "auto";
  onChangeSagittalSide?: (side: LegSide | "auto") => void;
  onMovePoseLandmark: (landmarkIndex: number, nextPoint: Point2D) => void;
  onMoveCalibrationPin: (
    side: LegSide,
    key: CalibrationPinKey,
    nextPoint: Point2D
  ) => void;
}

type ActiveDrag =
  | { kind: "pose"; index: number; label: string }
  | { kind: "calibration"; side: LegSide; key: CalibrationPinKey; label: string };

const STAGE_WIDTH = 480;

function clamp01(value: number): number {
  return Math.min(0.98, Math.max(0.02, value));
}

function buildArcPath(
  center: Point2D,
  pA: Point2D,
  pB: Point2D,
  radius: number
): string {
  const a1 = Math.atan2(pA.y - center.y, pA.x - center.x);
  const a2 = Math.atan2(pB.y - center.y, pB.x - center.x);
  let diff = a2 - a1;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;

  const startX = center.x + radius * Math.cos(a1);
  const startY = center.y + radius * Math.sin(a1);
  const endX = center.x + radius * Math.cos(a2);
  const endY = center.y + radius * Math.sin(a2);
  const sweepFlag = diff >= 0 ? 1 : 0;

  return `M ${startX.toFixed(1)} ${startY.toFixed(1)} A ${radius} ${radius} 0 0 ${sweepFlag} ${endX.toFixed(1)} ${endY.toFixed(1)}`;
}

function buildSegmentOutline(
  a: Point2D,
  b: Point2D,
  rStart: number,
  rEnd: number
): string {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;

  const sL = { x: a.x + nx * rStart, y: a.y + ny * rStart };
  const sR = { x: a.x - nx * rStart, y: a.y - ny * rStart };
  const eR = { x: b.x - nx * rEnd, y: b.y - ny * rEnd };
  const eL = { x: b.x + nx * rEnd, y: b.y + ny * rEnd };

  const c1L = {
    x: sL.x + dx * 0.45 + nx * (rStart * 0.1),
    y: sL.y + dy * 0.45 + ny * (rStart * 0.1),
  };
  const c1R = {
    x: sR.x + dx * 0.45 - nx * (rStart * 0.1),
    y: sR.y + dy * 0.45 - ny * (rStart * 0.1),
  };

  return [
    `M ${sL.x.toFixed(1)} ${sL.y.toFixed(1)}`,
    `Q ${c1L.x.toFixed(1)} ${c1L.y.toFixed(1)} ${eL.x.toFixed(1)} ${eL.y.toFixed(1)}`,
    `A ${rEnd} ${rEnd} 0 0 0 ${eR.x.toFixed(1)} ${eR.y.toFixed(1)}`,
    `Q ${c1R.x.toFixed(1)} ${c1R.y.toFixed(1)} ${sR.x.toFixed(1)} ${sR.y.toFixed(1)}`,
    `A ${rStart} ${rStart} 0 0 0 ${sL.x.toFixed(1)} ${sL.y.toFixed(1)}`,
    "Z",
  ].join(" ");
}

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

function isValidLandmark(
  lm: NormalizedLandmark | undefined
): lm is NormalizedLandmark {
  return Boolean(lm && Number.isFinite(lm.x) && Number.isFinite(lm.y));
}

export const PoseStageOverlay: React.FC<PoseStageOverlayProps> = ({
  landmarks,
  analysis,
  aspectRatio,
  backgroundImageUrl,
  showAnatomySilhouette,
  showSkeleton,
  showAngleArcs,
  calibrationEnabled,
  calibration,
  strings,
  faceBlurEnabled = false,
  ghostLandmarks = null,
  sagittalSide = "auto",
  onChangeSagittalSide,
  onMovePoseLandmark,
  onMoveCalibrationPin,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [activeDrag, setActiveDrag] = useState<ActiveDrag | null>(null);

  const safeAspect = aspectRatio > 0 && Number.isFinite(aspectRatio) ? aspectRatio : 480 / 560;
  const stageHeight = Math.round(STAGE_WIDTH / safeAspect);

  const toPx = useCallback(
    (p: Point2D): Point2D => ({
      x: p.x * STAGE_WIDTH,
      y: p.y * stageHeight,
    }),
    [stageHeight]
  );

  const clientToNorm = useCallback(
    (clientX: number, clientY: number): Point2D | null => {
      const svg = svgRef.current;
      if (!svg) return null;
      const rect = svg.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return null;
      return {
        x: clamp01((clientX - rect.left) / rect.width),
        y: clamp01((clientY - rect.top) / rect.height),
      };
    },
    []
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!activeDrag) return;
      const norm = clientToNorm(e.clientX, e.clientY);
      if (!norm) return;
      if (activeDrag.kind === "pose") {
        onMovePoseLandmark(activeDrag.index, norm);
      } else {
        onMoveCalibrationPin(activeDrag.side, activeDrag.key, norm);
      }
    },
    [activeDrag, clientToNorm, onMovePoseLandmark, onMoveCalibrationPin]
  );

  const handlePointerEnd = useCallback(
    (e: React.PointerEvent<SVGSVGElement>) => {
      if (!activeDrag) return;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if capture was already released.
      }
      setActiveDrag(null);
    },
    [activeDrag]
  );

  const startPoseDrag = (
    e: React.PointerEvent,
    index: number,
    label: string
  ) => {
    e.stopPropagation();
    const svg = svgRef.current;
    if (svg && e.pointerId !== undefined) {
      try {
        svg.setPointerCapture(e.pointerId);
      } catch {
        // Ignore pointer capture failures in synthetic test events.
      }
    }
    setActiveDrag({ kind: "pose", index, label });
  };

  const startCalibrationDrag = (
    e: React.PointerEvent,
    side: LegSide,
    key: CalibrationPinKey,
    label: string
  ) => {
    e.stopPropagation();
    const svg = svgRef.current;
    if (svg && e.pointerId !== undefined) {
      try {
        svg.setPointerCapture(e.pointerId);
      } catch {
        // Ignore pointer capture failures in synthetic test events.
      }
    }
    setActiveDrag({ kind: "calibration", side, key, label });
  };

  const handleKeyNudge = (
    e: React.KeyboardEvent,
    current: Point2D,
    onMove: (next: Point2D) => void
  ) => {
    const step = e.shiftKey ? 0.02 : 0.006;
    if (e.key === "ArrowLeft") {
      e.preventDefault();
      onMove({ x: clamp01(current.x - step), y: current.y });
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      onMove({ x: clamp01(current.x + step), y: current.y });
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      onMove({ x: current.x, y: clamp01(current.y - step) });
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      onMove({ x: current.x, y: clamp01(current.y + step) });
    }
  };

  const rHip = toPx(landmarks[POSE_LANDMARK_INDEX.RIGHT_HIP]);
  const lHip = toPx(landmarks[POSE_LANDMARK_INDEX.LEFT_HIP]);
  const rKnee = toPx(landmarks[POSE_LANDMARK_INDEX.RIGHT_KNEE]);
  const lKnee = toPx(landmarks[POSE_LANDMARK_INDEX.LEFT_KNEE]);
  const rAnkle = toPx(landmarks[POSE_LANDMARK_INDEX.RIGHT_ANKLE]);
  const lAnkle = toPx(landmarks[POSE_LANDMARK_INDEX.LEFT_ANKLE]);
  const rHeel = toPx(landmarks[POSE_LANDMARK_INDEX.RIGHT_HEEL]);
  const lHeel = toPx(landmarks[POSE_LANDMARK_INDEX.LEFT_HEEL]);
  const rToe = toPx(landmarks[POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX]);
  const lToe = toPx(landmarks[POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX]);
  const rShoulder = toPx(landmarks[POSE_LANDMARK_INDEX.RIGHT_SHOULDER]);
  const lShoulder = toPx(landmarks[POSE_LANDMARK_INDEX.LEFT_SHOULDER]);

  const isAnterior = analysis.viewPlane === "anterior";
  const primarySag = analysis.sagittal[analysis.sagittal.primarySide];
  const pelvicTilt = analysis.anterior.pelvicTilt;
  const lowerHipY = Math.max(rHip.y, lHip.y);

  const renderLegOverlayAnterior = (side: LegSide) => {
    const m = analysis.anterior[side];
    const hip = toPx(m.coronal.hip);
    const knee = toPx(m.coronal.knee);
    const ankle = toPx(m.coronal.ankle);
    const axisPt = toPx(m.coronal.axisPointAtKnee);
    const color = coronalStrokeColor(m.coronal.classification);

    const asis = toPx(m.qAngle.points.asis);
    const patella = toPx(m.qAngle.points.patella);
    const tt = toPx(m.qAngle.points.tibialTuberosity);

    // Extend ASIS -> Patella past Patella for clean visual Q-angle wedge.
    const qDirX = patella.x - asis.x;
    const qDirY = patella.y - asis.y;
    const qLen = Math.max(1, Math.hypot(qDirX, qDirY));
    const qExt = {
      x: patella.x + (qDirX / qLen) * 58,
      y: patella.y + (qDirY / qLen) * 58,
    };

    const isViewerLeft = side === "right";
    const badgeOffsetX = isViewerLeft ? -86 : 28;
    const badgeX = Math.min(STAGE_WIDTH - 64, Math.max(6, knee.x + badgeOffsetX));
    const badgeY = Math.min(stageHeight - 40, Math.max(6, knee.y - 17));
    const devText =
      m.coronal.coronalDeviationDeg > 0
        ? `+${m.coronal.coronalDeviationDeg.toFixed(1)}°`
        : `${m.coronal.coronalDeviationDeg.toFixed(1)}°`;

    return (
      <g key={`overlay-${side}`}>
        {/* Mechanical axis dashed reference (Hip -> Ankle) */}
        <line
          x1={hip.x}
          y1={hip.y}
          x2={ankle.x}
          y2={ankle.y}
          stroke={color}
          strokeWidth={2}
          strokeDasharray="6 5"
          strokeOpacity={0.75}
        />

        {/* Skeleton segments */}
        {showSkeleton && (
          <>
            <line
              x1={hip.x}
              y1={hip.y}
              x2={knee.x}
              y2={knee.y}
              stroke={color}
              strokeWidth={4.5}
              strokeLinecap="round"
            />
            <line
              x1={knee.x}
              y1={knee.y}
              x2={ankle.x}
              y2={ankle.y}
              stroke={color}
              strokeWidth={4.5}
              strokeLinecap="round"
            />
            {/* Horizontal displacement tick between mechanical axis and knee center */}
            <line
              x1={axisPt.x}
              y1={axisPt.y}
              x2={knee.x}
              y2={knee.y}
              stroke={color}
              strokeWidth={2}
              strokeOpacity={0.85}
            />
          </>
        )}

        {/* Q-Angle vector lines */}
        {showAngleArcs && (
          <g data-testid={`q-angle-overlay-${side}`}>
            <line
              x1={asis.x}
              y1={asis.y}
              x2={patella.x}
              y2={patella.y}
              stroke="#d97706"
              strokeWidth={2}
              strokeDasharray="4 3"
              strokeOpacity={0.9}
            />
            <line
              x1={patella.x}
              y1={patella.y}
              x2={qExt.x}
              y2={qExt.y}
              stroke="#d97706"
              strokeWidth={1.6}
              strokeDasharray="3 3"
              strokeOpacity={0.65}
            />
            <line
              x1={patella.x}
              y1={patella.y}
              x2={tt.x}
              y2={tt.y}
              stroke="#f59e0b"
              strokeWidth={2.5}
              strokeLinecap="round"
            />
            {/* Q-Angle arc between extended ASIS-Patella line and Patella-TT vector */}
            <path
              d={buildArcPath(patella, qExt, tt, 30)}
              fill="none"
              stroke="#f59e0b"
              strokeWidth={2.2}
            />
            {/* Coronal deviation arc */}
            <path
              d={buildArcPath(knee, hip, ankle, 24)}
              fill="none"
              stroke={color}
              strokeWidth={2.4}
              strokeOpacity={0.9}
            />
            {/* Live Knee Angle Pill */}
            <g transform={`translate(${badgeX.toFixed(1)}, ${badgeY.toFixed(1)})`}>
              <rect
                width={58}
                height={34}
                rx={8}
                className="fill-slate-900/90 dark:fill-slate-950/95"
                stroke={color}
                strokeWidth={1.2}
              />
              <text
                x={29}
                y={13}
                textAnchor="middle"
                fill="#ffffff"
                fontSize={10.5}
                fontWeight={700}
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {devText}
              </text>
              <text
                x={29}
                y={26}
                textAnchor="middle"
                fill="#fcd34d"
                fontSize={9.5}
                fontWeight={600}
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {`Q ${m.qAngle.angleDeg.toFixed(1)}°`}
              </text>
            </g>
          </g>
        )}

        {/* Foot side label cleanly below floor line */}
        <text
          x={ankle.x}
          y={stageHeight - 18}
          textAnchor="middle"
          className="fill-slate-700 stroke-white/90 dark:fill-slate-200 dark:stroke-slate-900/90"
          fontSize={12.5}
          fontWeight={700}
          strokeWidth={3}
          strokeLinejoin="round"
          style={{ paintOrder: "stroke" }}
        >
          {side === "right" ? "R" : "L"}
        </text>
      </g>
    );
  };

  const renderPosePin = (
    idx: number,
    id: string,
    label: string,
    color: string,
    shortTag: string
  ) => {
    const norm = landmarks[idx];
    const px = toPx(norm);
    const isActive = activeDrag?.kind === "pose" && activeDrag.index === idx;

    return (
      <g
        key={id}
        id={id}
        data-testid={id}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuetext={`x ${Math.round(norm.x * 100)}%, y ${Math.round(norm.y * 100)}%`}
        className="cursor-grab active:cursor-grabbing outline-none focus-visible:opacity-100"
        style={{ touchAction: "none" }}
        onPointerDown={(e) => startPoseDrag(e, idx, label)}
        onKeyDown={(e) =>
          handleKeyNudge(e, norm, (next) => onMovePoseLandmark(idx, next))
        }
      >
        <circle cx={px.x} cy={px.y} r={20} fill="transparent" />
        <circle
          cx={px.x}
          cy={px.y}
          r={isActive ? 13 : 10}
          fill={color}
          fillOpacity={isActive ? 0.35 : 0.2}
        />
        <circle
          cx={px.x}
          cy={px.y}
          r={isActive ? 8 : 6.8}
          fill="#ffffff"
          stroke={color}
          strokeWidth={3}
        />
        <text
          x={px.x}
          y={px.y - 14}
          textAnchor="middle"
          fontSize={9.5}
          fontWeight={700}
          strokeWidth={3.2}
          strokeLinejoin="round"
          style={{ paintOrder: "stroke" }}
          className="fill-slate-800 stroke-white/95 dark:fill-slate-100 dark:stroke-slate-900/95 pointer-events-none select-none"
        >
          {shortTag}
        </text>
      </g>
    );
  };

  const renderCalibrationPin = (
    side: LegSide,
    key: CalibrationPinKey,
    shortTag: string
  ) => {
    const currentNorm =
      calibration[side]?.[key] ?? analysis.anterior[side].qAngle.points[key];
    const px = toPx(currentNorm);
    const isActive =
      activeDrag?.kind === "calibration" &&
      activeDrag.side === side &&
      activeDrag.key === key;
    const isManual = Boolean(calibration[side]?.[key]);
    const color = key === "patella" ? "#f59e0b" : isManual ? "#059669" : "#d97706";
    const id = `pin-${side}-${key === "tibialTuberosity" ? "tt" : key}`;
    const label = `${side === "right" ? "Right" : "Left"} ${key}`;

    // Place Patella label centered above the diamond pin so it never collides with the lateral knee angle pill or opposite leg.
    const labelX =
      key === "patella" ? px.x : px.x + (side === "right" ? -14 : 14);
    const labelY = key === "patella" ? px.y - 23 : px.y + 4;
    const labelAnchor =
      key === "patella" ? "middle" : side === "right" ? "end" : "start";

    return (
      <g
        key={id}
        id={id}
        data-testid={id}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuetext={`x ${Math.round(currentNorm.x * 100)}%, y ${Math.round(currentNorm.y * 100)}%`}
        className="cursor-grab active:cursor-grabbing outline-none"
        style={{ touchAction: "none" }}
        onPointerDown={(e) => startCalibrationDrag(e, side, key, label)}
        onKeyDown={(e) =>
          handleKeyNudge(e, currentNorm, (next) =>
            onMoveCalibrationPin(side, key, next)
          )
        }
      >
        <circle cx={px.x} cy={px.y} r={20} fill="transparent" />
        {/* Diamond marker for bony calibration pins */}
        <g transform={`translate(${px.x.toFixed(1)}, ${px.y.toFixed(1)}) rotate(45)`}>
          <rect
            x={isActive ? -10 : -8}
            y={isActive ? -10 : -8}
            width={isActive ? 20 : 16}
            height={isActive ? 20 : 16}
            rx={2}
            fill={color}
            fillOpacity={0.25}
          />
          <rect
            x={-5.5}
            y={-5.5}
            width={11}
            height={11}
            rx={1.5}
            fill="#ffffff"
            stroke={color}
            strokeWidth={2.5}
          />
        </g>
        <text
          x={labelX}
          y={labelY}
          textAnchor={labelAnchor}
          fontSize={9.5}
          fontWeight={700}
          strokeWidth={3.5}
          strokeLinejoin="round"
          style={{ paintOrder: "stroke" }}
          className="fill-amber-800 stroke-white/95 dark:fill-amber-200 dark:stroke-slate-900/95 pointer-events-none select-none"
        >
          {shortTag}
        </text>
      </g>
    );
  };

  const sagPxHip = toPx(primarySag.hip);
  const sagPxKnee = toPx(primarySag.knee);
  const sagPxAnkle = toPx(primarySag.ankle);
  const sagPxHeel = toPx(primarySag.heel);
  const sagPxToe = toPx(primarySag.footIndex);
  const sagColor = sagittalStrokeColor(primarySag.classification);

  const sagPillX = Math.min(
    STAGE_WIDTH - 84,
    Math.max(6, sagPxKnee.x + (primarySag.facingDirection > 0 ? 22 : -100))
  );
  const sagPillY = Math.min(stageHeight - 42, Math.max(6, sagPxKnee.y - 20));

  const faceRegion =
    faceBlurEnabled && backgroundImageUrl
      ? extractFacePrivacyRegion(landmarks)
      : null;

  const renderGhostOverlay = () => {
    if (!ghostLandmarks || ghostLandmarks.length < 33) {
      return null;
    }

    if (isAnterior) {
      const indices = [
        POSE_LANDMARK_INDEX.RIGHT_HIP,
        POSE_LANDMARK_INDEX.LEFT_HIP,
        POSE_LANDMARK_INDEX.RIGHT_KNEE,
        POSE_LANDMARK_INDEX.LEFT_KNEE,
        POSE_LANDMARK_INDEX.RIGHT_ANKLE,
        POSE_LANDMARK_INDEX.LEFT_ANKLE,
      ];
      if (!indices.every((idx) => isValidLandmark(ghostLandmarks[idx]))) {
        return null;
      }
      const gRHip = toPx(ghostLandmarks[POSE_LANDMARK_INDEX.RIGHT_HIP]);
      const gLHip = toPx(ghostLandmarks[POSE_LANDMARK_INDEX.LEFT_HIP]);
      const gRKnee = toPx(ghostLandmarks[POSE_LANDMARK_INDEX.RIGHT_KNEE]);
      const gLKnee = toPx(ghostLandmarks[POSE_LANDMARK_INDEX.LEFT_KNEE]);
      const gRAnkle = toPx(ghostLandmarks[POSE_LANDMARK_INDEX.RIGHT_ANKLE]);
      const gLAnkle = toPx(ghostLandmarks[POSE_LANDMARK_INDEX.LEFT_ANKLE]);

      return (
        <g
          data-testid="ghost-skeleton-overlay"
          opacity={0.55}
          className="pointer-events-none"
        >
          <line
            x1={gRHip.x}
            y1={gRHip.y}
            x2={gLHip.x}
            y2={gLHip.y}
            stroke="#8b5cf6"
            strokeWidth={3}
            strokeDasharray="6 4"
            strokeLinecap="round"
          />
          <polyline
            points={`${gRHip.x},${gRHip.y} ${gRKnee.x},${gRKnee.y} ${gRAnkle.x},${gRAnkle.y}`}
            fill="none"
            stroke="#8b5cf6"
            strokeWidth={3.5}
            strokeDasharray="6 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <polyline
            points={`${gLHip.x},${gLHip.y} ${gLKnee.x},${gLKnee.y} ${gLAnkle.x},${gLAnkle.y}`}
            fill="none"
            stroke="#8b5cf6"
            strokeWidth={3.5}
            strokeDasharray="6 4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {[gRHip, gLHip, gRKnee, gLKnee, gRAnkle, gLAnkle].map((pt, idx) => (
            <circle key={idx} cx={pt.x} cy={pt.y} r={4.5} fill="#8b5cf6" />
          ))}
        </g>
      );
    }

    const sideIsRight = primarySag.side === "right";
    const sHipIdx = sideIsRight
      ? POSE_LANDMARK_INDEX.RIGHT_HIP
      : POSE_LANDMARK_INDEX.LEFT_HIP;
    const sKneeIdx = sideIsRight
      ? POSE_LANDMARK_INDEX.RIGHT_KNEE
      : POSE_LANDMARK_INDEX.LEFT_KNEE;
    const sAnkleIdx = sideIsRight
      ? POSE_LANDMARK_INDEX.RIGHT_ANKLE
      : POSE_LANDMARK_INDEX.LEFT_ANKLE;
    const sHeelIdx = sideIsRight
      ? POSE_LANDMARK_INDEX.RIGHT_HEEL
      : POSE_LANDMARK_INDEX.LEFT_HEEL;
    const sToeIdx = sideIsRight
      ? POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX
      : POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX;
    const sagIndices = [sHipIdx, sKneeIdx, sAnkleIdx, sHeelIdx, sToeIdx];
    if (!sagIndices.every((idx) => isValidLandmark(ghostLandmarks[idx]))) {
      return null;
    }

    const gHip = toPx(ghostLandmarks[sHipIdx]);
    const gKnee = toPx(ghostLandmarks[sKneeIdx]);
    const gAnkle = toPx(ghostLandmarks[sAnkleIdx]);
    const gHeel = toPx(ghostLandmarks[sHeelIdx]);
    const gToe = toPx(ghostLandmarks[sToeIdx]);

    return (
      <g
        data-testid="ghost-skeleton-overlay"
        opacity={0.55}
        className="pointer-events-none"
      >
        <polyline
          points={`${gHip.x},${gHip.y} ${gKnee.x},${gKnee.y} ${gAnkle.x},${gAnkle.y} ${gHeel.x},${gHeel.y} ${gToe.x},${gToe.y}`}
          fill="none"
          stroke="#8b5cf6"
          strokeWidth={3.5}
          strokeDasharray="6 4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {[gHip, gKnee, gAnkle, gHeel, gToe].map((pt, idx) => (
          <circle key={idx} cx={pt.x} cy={pt.y} r={4.5} fill="#8b5cf6" />
        ))}
      </g>
    );
  };

  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700/80 dark:bg-slate-900/70">
      {/* Subtle orientation label bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white/80 px-3 py-1.5 text-[11px] font-medium text-slate-600 dark:border-slate-700/70 dark:bg-slate-900/90 dark:text-slate-300">
        <span>
          {isAnterior
            ? strings.patientOrientationAnterior
            : strings.patientOrientationSagittal}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          {!isAnterior && onChangeSagittalSide && (
            <div
              className="no-print inline-flex items-center gap-1"
              role="group"
              aria-label={strings.sagittalSideLabel}
            >
              <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                {strings.sagittalSideLabel}
              </span>
              {(
                [
                  { id: "btn-sagittal-side-auto", value: "auto", label: strings.sagittalSideAutoOpt },
                  { id: "btn-sagittal-side-right", value: "right", label: strings.sagittalSideRightOpt },
                  { id: "btn-sagittal-side-left", value: "left", label: strings.sagittalSideLeftOpt },
                ] as const
              ).map((opt) => {
                const selected = sagittalSide === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    id={opt.id}
                    aria-pressed={selected}
                    onClick={() => onChangeSagittalSide(opt.value)}
                    className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                      selected
                        ? "bg-teal-600 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          )}
          {activeDrag && (
            <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-semibold text-teal-800 dark:bg-teal-900/50 dark:text-teal-200">
              {activeDrag.label}
            </span>
          )}
        </div>
      </div>

      <div className="relative mx-auto flex w-full max-w-[520px] items-center justify-center">
        {backgroundImageUrl && (
          <img
            src={backgroundImageUrl}
            alt="Standing posture capture"
            className="block h-auto w-full select-none object-contain"
            draggable={false}
          />
        )}

        <svg
          ref={svgRef}
          viewBox={`0 0 ${STAGE_WIDTH} ${stageHeight}`}
          className={
            backgroundImageUrl
              ? "absolute inset-0 h-full w-full select-none"
              : "block h-auto w-full select-none"
          }
          style={{ touchAction: "none" }}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onPointerCancel={handlePointerEnd}
          data-testid="pose-stage-svg"
        >
          {/* Subtle floor & midline clinical backdrop for Demo Preset mode */}
          {!backgroundImageUrl && (
            <g>
              <line
                x1={24}
                y1={stageHeight - 40}
                x2={STAGE_WIDTH - 24}
                y2={stageHeight - 40}
                className="stroke-slate-300 dark:stroke-slate-700"
                strokeWidth={2}
              />
              {isAnterior && (
                <line
                  x1={STAGE_WIDTH / 2}
                  y1={28}
                  x2={STAGE_WIDTH / 2}
                  y2={stageHeight - 40}
                  className="stroke-slate-200 dark:stroke-slate-800"
                  strokeWidth={1.5}
                  strokeDasharray="6 6"
                />
              )}
            </g>
          )}

          {/* Dynamic Anatomical Lower-Body Silhouette */}
          {showAnatomySilhouette && !backgroundImageUrl && isAnterior && (
            <g className="fill-teal-700/12 stroke-teal-800/35 dark:fill-teal-400/14 dark:stroke-teal-300/35">
              {/* Pelvis / shorts base */}
              <path
                d={`M ${(rHip.x - 36).toFixed(1)} ${(rHip.y - 44).toFixed(1)}
                    Q ${(STAGE_WIDTH / 2).toFixed(1)} ${(Math.min(rHip.y, lHip.y) - 54).toFixed(1)}
                      ${(lHip.x + 36).toFixed(1)} ${(lHip.y - 44).toFixed(1)}
                    L ${(lHip.x + 40).toFixed(1)} ${(lHip.y + 18).toFixed(1)}
                    Q ${(STAGE_WIDTH / 2).toFixed(1)} ${(Math.max(rHip.y, lHip.y) + 34).toFixed(1)}
                      ${(rHip.x - 40).toFixed(1)} ${(rHip.y + 18).toFixed(1)} Z`}
                strokeWidth={1.8}
              />
              {/* Torso fade cue */}
              <path
                d={`M ${(rShoulder.x + 12).toFixed(1)} ${rShoulder.y.toFixed(1)}
                    L ${(rHip.x - 30).toFixed(1)} ${(rHip.y - 42).toFixed(1)}
                    L ${(lHip.x + 30).toFixed(1)} ${(lHip.y - 42).toFixed(1)}
                    L ${(lShoulder.x - 12).toFixed(1)} ${lShoulder.y.toFixed(1)} Z`}
                className="fill-slate-400/10 stroke-slate-400/30 dark:fill-slate-600/20 dark:stroke-slate-600/40"
                strokeWidth={1.2}
                strokeDasharray="4 4"
              />
              {/* Right thigh & calf */}
              <path d={buildSegmentOutline(rHip, rKnee, 34, 24)} strokeWidth={1.6} />
              <path d={buildSegmentOutline(rKnee, rAnkle, 24, 15)} strokeWidth={1.6} />
              {/* Left thigh & calf */}
              <path d={buildSegmentOutline(lHip, lKnee, 34, 24)} strokeWidth={1.6} />
              <path d={buildSegmentOutline(lKnee, lAnkle, 24, 15)} strokeWidth={1.6} />
              {/* Patellae */}
              <ellipse cx={rKnee.x} cy={rKnee.y} rx={13} ry={15} className="fill-white/55 stroke-teal-700/45 dark:fill-slate-800/60 dark:stroke-teal-300/40" strokeWidth={1.4} />
              <ellipse cx={lKnee.x} cy={lKnee.y} rx={13} ry={15} className="fill-white/55 stroke-teal-700/45 dark:fill-slate-800/60 dark:stroke-teal-300/40" strokeWidth={1.4} />
              {/* Feet */}
              <ellipse
                cx={(rHeel.x + rToe.x) / 2}
                cy={(rAnkle.y + rToe.y) / 2 + 4}
                rx={21}
                ry={10}
                strokeWidth={1.5}
              />
              <ellipse
                cx={(lHeel.x + lToe.x) / 2}
                cy={(lAnkle.y + lToe.y) / 2 + 4}
                rx={21}
                ry={10}
                strokeWidth={1.5}
              />
            </g>
          )}

          {showAnatomySilhouette && !backgroundImageUrl && !isAnterior && (
            <g className="fill-teal-700/12 stroke-teal-800/35 dark:fill-teal-400/14 dark:stroke-teal-300/35">
              {/* Pelvis / hip torso silhouette */}
              <path
                d={`M ${(sagPxHip.x - 30).toFixed(1)} ${(sagPxHip.y - 58).toFixed(1)}
                    L ${(sagPxHip.x + 28).toFixed(1)} ${(sagPxHip.y - 58).toFixed(1)}
                    L ${(sagPxHip.x + 34).toFixed(1)} ${(sagPxHip.y + 18).toFixed(1)}
                    L ${(sagPxHip.x - 34).toFixed(1)} ${(sagPxHip.y + 18).toFixed(1)} Z`}
                strokeWidth={1.6}
              />
              {/* Thigh & calf */}
              <path d={buildSegmentOutline(sagPxHip, sagPxKnee, 34, 24)} strokeWidth={1.8} />
              <path d={buildSegmentOutline(sagPxKnee, sagPxAnkle, 24, 15)} strokeWidth={1.8} />
              {/* Side foot profile */}
              <path
                d={`M ${sagPxHeel.x.toFixed(1)} ${(sagPxHeel.y + 6).toFixed(1)}
                    Q ${(sagPxAnkle.x - 8).toFixed(1)} ${(sagPxAnkle.y - 10).toFixed(1)}
                      ${(sagPxAnkle.x + 12).toFixed(1)} ${(sagPxAnkle.y - 2).toFixed(1)}
                    L ${(sagPxToe.x + 10).toFixed(1)} ${(sagPxToe.y + 4).toFixed(1)}
                    Q ${(sagPxAnkle.x + 16).toFixed(1)} ${(sagPxHeel.y + 12).toFixed(1)}
                      ${sagPxHeel.x.toFixed(1)} ${(sagPxHeel.y + 6).toFixed(1)} Z`}
                strokeWidth={1.6}
              />
            </g>
          )}

          {/* Optional dashed violet baseline ghost overlay */}
          {renderGhostOverlay()}

          {/* ANTERIOR OVERLAY */}
          {isAnterior && (
            <g>
              {/* Pelvic horizontal reference & hip line */}
              <line
                x1={Math.min(rHip.x, lHip.x) - 24}
                y1={lowerHipY}
                x2={Math.max(rHip.x, lHip.x) + 24}
                y2={lowerHipY}
                stroke={pelvicTilt.asymmetryFlag ? "#e11d48" : "#64748b"}
                strokeWidth={1.5}
                strokeDasharray="4 4"
                strokeOpacity={0.75}
              />
              <line
                x1={rHip.x}
                y1={rHip.y}
                x2={lHip.x}
                y2={lHip.y}
                stroke={pelvicTilt.asymmetryFlag ? "#e11d48" : "#0d9488"}
                strokeWidth={3}
                strokeLinecap="round"
              />
              <g
                transform={`translate(${((rHip.x + lHip.x) / 2 - 36).toFixed(1)}, ${(Math.min(rHip.y, lHip.y) - 34).toFixed(1)})`}
              >
                <rect
                  width={72}
                  height={20}
                  rx={10}
                  fill={pelvicTilt.asymmetryFlag ? "#be123c" : "#0f172a"}
                  fillOpacity={0.88}
                />
                <text
                  x={36}
                  y={13.5}
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize={10}
                  fontWeight={700}
                  style={{ fontVariantNumeric: "tabular-nums" }}
                >
                  {`Tilt ${pelvicTilt.tiltDeg.toFixed(1)}°`}
                </text>
              </g>

              {renderLegOverlayAnterior("right")}
              {renderLegOverlayAnterior("left")}

              {/* Interactive Pins */}
              {!calibrationEnabled ? (
                <g>
                  {renderPosePin(POSE_LANDMARK_INDEX.RIGHT_HIP, "pin-right-hip", "Right Hip", "#0d9488", "R Hip")}
                  {renderPosePin(POSE_LANDMARK_INDEX.LEFT_HIP, "pin-left-hip", "Left Hip", "#0d9488", "L Hip")}
                  {renderPosePin(POSE_LANDMARK_INDEX.RIGHT_KNEE, "pin-right-knee", "Right Knee", coronalStrokeColor(analysis.anterior.right.coronal.classification), "R Knee")}
                  {renderPosePin(POSE_LANDMARK_INDEX.LEFT_KNEE, "pin-left-knee", "Left Knee", coronalStrokeColor(analysis.anterior.left.coronal.classification), "L Knee")}
                  {renderPosePin(POSE_LANDMARK_INDEX.RIGHT_ANKLE, "pin-right-ankle", "Right Ankle", "#0f766e", "R Ankle")}
                  {renderPosePin(POSE_LANDMARK_INDEX.LEFT_ANKLE, "pin-left-ankle", "Left Ankle", "#0f766e", "L Ankle")}
                </g>
              ) : (
                <g data-testid="bony-calibration-pins">
                  {renderCalibrationPin("right", "asis", "R ASIS")}
                  {renderCalibrationPin("right", "patella", "R Patella")}
                  {renderCalibrationPin("right", "tibialTuberosity", "R TT")}
                  {renderCalibrationPin("left", "asis", "L ASIS")}
                  {renderCalibrationPin("left", "patella", "L Patella")}
                  {renderCalibrationPin("left", "tibialTuberosity", "L TT")}
                </g>
              )}
            </g>
          )}

          {/* SAGITTAL OVERLAY */}
          {!isAnterior && (
            <g>
              {/* Vertical plumb line reference through ankle */}
              <line
                x1={sagPxAnkle.x}
                y1={sagPxHip.y - 24}
                x2={sagPxAnkle.x}
                y2={sagPxHeel.y + 8}
                className="stroke-slate-400 dark:stroke-slate-600"
                strokeWidth={1.5}
                strokeDasharray="5 5"
              />
              {/* Mechanical Hip -> Ankle line */}
              <line
                x1={sagPxHip.x}
                y1={sagPxHip.y}
                x2={sagPxAnkle.x}
                y2={sagPxAnkle.y}
                stroke={sagColor}
                strokeWidth={2}
                strokeDasharray="6 5"
                strokeOpacity={0.75}
              />
              {showSkeleton && (
                <>
                  <line
                    x1={sagPxHip.x}
                    y1={sagPxHip.y}
                    x2={sagPxKnee.x}
                    y2={sagPxKnee.y}
                    stroke={sagColor}
                    strokeWidth={5}
                    strokeLinecap="round"
                  />
                  <line
                    x1={sagPxKnee.x}
                    y1={sagPxKnee.y}
                    x2={sagPxAnkle.x}
                    y2={sagPxAnkle.y}
                    stroke={sagColor}
                    strokeWidth={5}
                    strokeLinecap="round"
                  />
                  <line
                    x1={sagPxHeel.x}
                    y1={sagPxHeel.y}
                    x2={sagPxToe.x}
                    y2={sagPxToe.y}
                    stroke="#0f766e"
                    strokeWidth={3.5}
                    strokeLinecap="round"
                  />
                </>
              )}
              {showAngleArcs && (
                <g>
                  <path
                    d={buildArcPath(sagPxKnee, sagPxHip, sagPxAnkle, 32)}
                    fill="none"
                    stroke={sagColor}
                    strokeWidth={2.6}
                  />
                  <g
                    transform={`translate(${sagPillX.toFixed(1)}, ${sagPillY.toFixed(1)})`}
                  >
                    <rect
                      width={78}
                      height={36}
                      rx={8}
                      className="fill-slate-900/90 dark:fill-slate-950/95"
                      stroke={sagColor}
                      strokeWidth={1.3}
                    />
                    <text
                      x={39}
                      y={15}
                      textAnchor="middle"
                      fill="#ffffff"
                      fontSize={11.5}
                      fontWeight={700}
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {`${primarySag.extensionAngleDeg > 0 ? "+" : ""}${primarySag.extensionAngleDeg.toFixed(1)}°`}
                    </text>
                    <text
                      x={39}
                      y={28}
                      textAnchor="middle"
                      fill="#99f6e4"
                      fontSize={9}
                      fontWeight={600}
                    >
                      {`${primarySag.interiorAngleDeg.toFixed(1)}°`}
                    </text>
                  </g>
                </g>
              )}

              {/* Sagittal draggable pins */}
              {renderPosePin(
                primarySag.side === "right" ? POSE_LANDMARK_INDEX.RIGHT_HIP : POSE_LANDMARK_INDEX.LEFT_HIP,
                "pin-sagittal-hip",
                "Hip",
                "#0d9488",
                "Hip"
              )}
              {renderPosePin(
                primarySag.side === "right" ? POSE_LANDMARK_INDEX.RIGHT_KNEE : POSE_LANDMARK_INDEX.LEFT_KNEE,
                "pin-sagittal-knee",
                "Knee",
                sagColor,
                "Knee"
              )}
              {renderPosePin(
                primarySag.side === "right" ? POSE_LANDMARK_INDEX.RIGHT_ANKLE : POSE_LANDMARK_INDEX.LEFT_ANKLE,
                "pin-sagittal-ankle",
                "Ankle",
                "#0f766e",
                "Ankle"
              )}
              {renderPosePin(
                primarySag.side === "right" ? POSE_LANDMARK_INDEX.RIGHT_HEEL : POSE_LANDMARK_INDEX.LEFT_HEEL,
                "pin-sagittal-heel",
                "Heel",
                "#64748b",
                "Heel"
              )}
              {renderPosePin(
                primarySag.side === "right" ? POSE_LANDMARK_INDEX.RIGHT_FOOT_INDEX : POSE_LANDMARK_INDEX.LEFT_FOOT_INDEX,
                "pin-sagittal-toe",
                "Toe",
                "#64748b",
                "Toe"
              )}
            </g>
          )}
          {/* PDPA Auto Face Privacy Mask */}
          {faceBlurEnabled && backgroundImageUrl && faceRegion && faceRegion.visible && (() => {
            const cx = faceRegion.cx * STAGE_WIDTH;
            const cy = faceRegion.cy * stageHeight;
            const rx = faceRegion.rx * STAGE_WIDTH;
            const ry = faceRegion.ry * stageHeight;
            const labelY = Math.min(stageHeight - 10, Math.max(12, cy + 3));
            return (
              <g data-testid="face-privacy-mask" className="pointer-events-none">
                <ellipse
                  cx={cx}
                  cy={cy}
                  rx={rx}
                  ry={ry}
                  fill="#0f172a"
                  fillOpacity={0.94}
                  stroke="#5eead4"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                />
                <text
                  x={Math.min(STAGE_WIDTH - 36, Math.max(36, cx))}
                  y={labelY}
                  textAnchor="middle"
                  fill="#99f6e4"
                  fontSize={Math.max(8.5, Math.min(10.5, rx * 0.28))}
                  fontWeight={700}
                >
                  {strings.btnFaceBlurOn}
                </text>
              </g>
            );
          })()}
        </svg>
      </div>

      {/* Compact legend bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-white/80 px-3 py-2 text-[11px] text-slate-600 dark:border-slate-700/70 dark:bg-slate-900/90 dark:text-slate-300">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-full border-2 border-teal-600 bg-white dark:border-teal-400" />
            {strings.pinLegendPose}
          </span>
          {isAnterior && (
            <span className="inline-flex items-center gap-1.5">
              <span className="inline-block h-2.5 w-2.5 rotate-45 border-2 border-amber-500 bg-white" />
              {strings.pinLegendCalibrated}
            </span>
          )}
        </div>
        <span className="text-slate-500 dark:text-slate-400">
          {calibrationEnabled && isAnterior
            ? strings.stageHintCalibrate
            : strings.stageHintPreset}
        </span>
      </div>
    </div>
  );
};
