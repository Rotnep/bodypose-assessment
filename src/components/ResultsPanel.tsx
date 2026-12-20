import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCopy,
  Download,
  FileJson,
  Info,
  Ruler,
  ShieldAlert,
} from "lucide-react";
import {
  toPTBaselineDeformityPayload,
  type AlignmentAnalysisResult,
  type AnteriorLegMetrics,
  type DeformitySeverity,
  type PTDeformityType,
} from "../biomechanics/kneeAlignment";
import type { AppLanguage, UIStrings } from "../i18n/translations";

interface ResultsPanelProps {
  analysis: AlignmentAnalysisResult;
  language: AppLanguage;
  strings: UIStrings;
  hasActivePose?: boolean;
}

function severityLabel(severity: DeformitySeverity | null, strings: UIStrings): string {
  if (severity === "mild") return strings.sevMild;
  if (severity === "moderate") return strings.sevModerate;
  if (severity === "severe") return strings.sevSevere;
  return "";
}

function severityPillClasses(severity: DeformitySeverity | null): string {
  if (severity === "severe") {
    return "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700/70 dark:bg-rose-950/50 dark:text-rose-200";
  }
  if (severity === "moderate") {
    return "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/50 dark:text-amber-200";
  }
  if (severity === "mild") {
    return "border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700/70 dark:bg-sky-950/50 dark:text-sky-200";
  }
  return "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700/70 dark:bg-emerald-950/50 dark:text-emerald-200";
}

function deformityLabel(type: PTDeformityType, strings: UIStrings): string {
  switch (type) {
    case "varus":
      return strings.clsVarus;
    case "valgus":
      return strings.clsValgus;
    case "flexion_contracture":
      return strings.clsFlexionContracture;
    case "recurvatum":
      return strings.clsRecurvatum;
    default:
      return strings.clsNeutral;
  }
}

const QAngleGauge: React.FC<{
  value: number;
  min: number;
  max: number;
  status: "normal" | "elevated" | "decreased";
}> = ({ value, min, max, status }) => {
  const scaleMin = 0;
  const scaleMax = 30;
  const bandLeft = ((min - scaleMin) / (scaleMax - scaleMin)) * 100;
  const bandWidth = ((max - min) / (scaleMax - scaleMin)) * 100;
  const clampedPct = Math.min(
    99,
    Math.max(1, ((value - scaleMin) / (scaleMax - scaleMin)) * 100)
  );
  const markerColor =
    status === "normal"
      ? "bg-emerald-600 dark:bg-emerald-400"
      : status === "elevated"
        ? "bg-amber-600 dark:bg-amber-400"
        : "bg-sky-600 dark:bg-sky-400";

  return (
    <div className="mt-2">
      <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div
          className="absolute bottom-0 top-0 rounded-full bg-emerald-400/55 dark:bg-emerald-500/45"
          style={{ left: `${bandLeft}%`, width: `${bandWidth}%` }}
        />
        <span
          className={`absolute top-1/2 h-3.5 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm ring-2 ring-white dark:ring-slate-900 ${markerColor}`}
          style={{ left: `${clampedPct}%` }}
        />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-slate-400 tabular-nums-clinical">
        <span>0°</span>
        <span>{`${min}°–${max}°`}</span>
        <span>30°</span>
      </div>
    </div>
  );
};

const AnteriorLegCard: React.FC<{
  title: string;
  metrics: AnteriorLegMetrics;
  strings: UIStrings;
  testId: string;
}> = ({ title, metrics, strings, testId }) => {
  const { coronal, qAngle } = metrics;
  const coronalText =
    coronal.classification === "varus"
      ? strings.clsVarus
      : coronal.classification === "valgus"
        ? strings.clsValgus
        : strings.clsNeutral;
  const qStatusText =
    qAngle.classification === "elevated"
      ? strings.qElevated
      : qAngle.classification === "decreased"
        ? strings.qDecreased
        : strings.qNormal;
  const isCalibrated = qAngle.source === "calibrated_landmarks";

  return (
    <div
      data-testid={testId}
      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-700/80 dark:bg-slate-800/45"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
          {title}
        </h3>
        <span
          className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${severityPillClasses(coronal.severity)}`}
        >
          {coronal.severity
            ? `${coronalText} · ${severityLabel(coronal.severity, strings)}`
            : coronalText}
        </span>
      </div>

      {/* Coronal HKA-Proxy row */}
      <div className="mt-3 grid grid-cols-2 gap-2 border-b border-slate-200/80 pb-3 dark:border-slate-700/70">
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {strings.deviationLabel}
          </p>
          <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums-clinical dark:text-white">
            {coronal.coronalDeviationDeg > 0
              ? `+${coronal.coronalDeviationDeg.toFixed(1)}°`
              : `${coronal.coronalDeviationDeg.toFixed(1)}°`}
          </p>
        </div>
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {strings.hkaProxyLabel}
          </p>
          <p className="mt-0.5 text-lg font-bold text-slate-800 tabular-nums-clinical dark:text-slate-100">
            {`${coronal.hkaProxyAngleDeg.toFixed(1)}°`}
          </p>
        </div>
      </div>

      {/* Q-Angle row */}
      <div className="mt-3">
        <div className="flex flex-wrap items-center justify-between gap-1.5">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {strings.qAngleLabel}
          </span>
          <span
            data-testid={`${testId}-q-source`}
            className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
              isCalibrated
                ? "bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200"
                : "bg-slate-200/80 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
            }`}
          >
            {isCalibrated ? strings.sourceCalibrated : strings.sourceEstimated}
          </span>
        </div>

        <div className="mt-1 flex items-baseline justify-between gap-2">
          <span
            data-testid={`${testId}-q-value`}
            className="text-2xl font-bold text-slate-900 tabular-nums-clinical dark:text-white"
          >
            {`${qAngle.angleDeg.toFixed(1)}°`}
          </span>
          <span
            className={`text-xs font-semibold ${
              qAngle.classification === "normal"
                ? "text-emerald-700 dark:text-emerald-300"
                : qAngle.classification === "elevated"
                  ? "text-amber-700 dark:text-amber-300"
                  : "text-sky-700 dark:text-sky-300"
            }`}
          >
            {qStatusText}
          </span>
        </div>

        <QAngleGauge
          value={qAngle.angleDeg}
          min={qAngle.referenceRange.min}
          max={qAngle.referenceRange.max}
          status={qAngle.classification}
        />
      </div>
    </div>
  );
};

export const ResultsPanel: React.FC<ResultsPanelProps> = ({
  analysis,
  language,
  strings,
  hasActivePose = true,
}) => {
  const [copied, setCopied] = useState(false);
  const [showJsonPreview, setShowJsonPreview] = useState(false);
  const [showChecklist, setShowChecklist] = useState(true);

  const exportPayload = useMemo(
    () => toPTBaselineDeformityPayload(analysis, { language }),
    [analysis, language]
  );
  const jsonText = useMemo(
    () => JSON.stringify(exportPayload, null, 2),
    [exportPayload]
  );

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(jsonText);
      } else {
        const el = document.createElement("textarea");
        el.value = jsonText;
        document.body.appendChild(el);
        el.select();
        document.execCommand("copy");
        document.body.removeChild(el);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  const handleDownload = () => {
    const blob = new Blob([jsonText], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pt-pose-screening-${analysis.viewPlane}-${analysis.primaryDeformity}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const primaryText =
    analysis.viewPlane === "sagittal" && analysis.primaryDeformity === "none"
      ? strings.clsNormalSagittal
      : deformityLabel(analysis.primaryDeformity, strings);

  const primarySideLabel =
    analysis.primarySide === "bilateral"
      ? strings.sideBilateral
      : analysis.primarySide === "right"
        ? strings.sideRight
        : analysis.primarySide === "left"
          ? strings.sideLeft
          : null;

  const pelvic = analysis.anterior.pelvicTilt;
  const sagPrimary = analysis.sagittal[analysis.sagittal.primarySide];

  const sagGaugePct = Math.min(
    99,
    Math.max(1, ((sagPrimary.extensionAngleDeg + 20) / 45) * 100)
  );

  return (
    <div className="space-y-4">
      {/* Clinical Disclaimer */}
      <div
        role="note"
        className="flex items-start gap-2.5 rounded-xl border border-amber-300/90 bg-amber-50/90 p-3 text-xs leading-relaxed text-amber-950 dark:border-amber-700/70 dark:bg-amber-950/35 dark:text-amber-100"
      >
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-300" />
        <div>
          <span className="font-bold">{`${strings.disclaimerTitle}: `}</span>
          <span>{strings.disclaimerBody}</span>
        </div>
      </div>

      {!hasActivePose && (
        <section className="clinical-card flex items-start gap-3 p-5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <Info className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {strings.awaitingPoseTitle}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {strings.awaitingPoseBody}
            </p>
          </div>
        </section>
      )}

      {/* Main Screening Results Card */}
      {hasActivePose && (
        <>
        <section className="clinical-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-teal-700 dark:text-teal-300">
              {strings.primaryAlignmentLabel}
            </p>
            <h2
              data-testid="primary-deformity-heading"
              className="mt-0.5 text-xl font-bold text-slate-900 dark:text-white"
            >
              {primaryText}
            </h2>
            {primarySideLabel && (
              <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                {primarySideLabel}
              </p>
            )}
          </div>
          <span
            data-testid="primary-severity-pill"
            className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-bold ${severityPillClasses(analysis.primarySeverity)}`}
          >
            {analysis.primarySeverity ? (
              <AlertTriangle className="h-3.5 w-3.5" />
            ) : (
              <CheckCircle2 className="h-3.5 w-3.5" />
            )}
            {analysis.primarySeverity
              ? severityLabel(analysis.primarySeverity, strings)
              : strings.clsNeutral}
          </span>
        </div>

        {/* Anterior Bilateral Cards */}
        {analysis.viewPlane === "anterior" ? (
          <div className="mt-4 space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <AnteriorLegCard
                title={strings.rightLegTitle}
                metrics={analysis.anterior.right}
                strings={strings}
                testId="leg-card-right"
              />
              <AnteriorLegCard
                title={strings.leftLegTitle}
                metrics={analysis.anterior.left}
                strings={strings}
                testId="leg-card-left"
              />
            </div>

            {/* Pelvic Tilt Card */}
            <div
              data-testid="pelvic-tilt-card"
              className={`rounded-xl border p-3.5 ${
                pelvic.asymmetryFlag
                  ? "border-rose-300 bg-rose-50/75 dark:border-rose-800/70 dark:bg-rose-950/35"
                  : "border-slate-200 bg-slate-50/70 dark:border-slate-700/80 dark:bg-slate-800/45"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Ruler className="h-4 w-4 text-teal-700 dark:text-teal-300" />
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {strings.pelvicTiltTitle}
                  </h3>
                </div>
                <span className="text-lg font-bold text-slate-900 tabular-nums-clinical dark:text-white">
                  {`${pelvic.tiltDeg.toFixed(1)}°`}
                </span>
              </div>
              <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span
                  className={
                    pelvic.asymmetryFlag
                      ? "font-semibold text-rose-800 dark:text-rose-200"
                      : "text-emerald-700 dark:text-emerald-300"
                  }
                >
                  {pelvic.asymmetryFlag
                    ? strings.pelvicTiltAsymmetry
                    : strings.pelvicTiltLevel}
                </span>
                <span className="font-medium text-slate-600 dark:text-slate-300">
                  {`${strings.higherSideLabel}: ${
                    pelvic.higherSide === "right"
                      ? strings.sideRight
                      : pelvic.higherSide === "left"
                        ? strings.sideLeft
                        : strings.sideLevel
                  }`}
                </span>
              </div>
            </div>
          </div>
        ) : (
          /* Sagittal Profile Card */
          <div
            data-testid="sagittal-profile-card"
            className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700/80 dark:bg-slate-800/45"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {strings.primarySagittalTitle}
              </h3>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {`${strings.sagittalSideAuto}: ${
                  sagPrimary.side === "right" ? strings.sideRight : strings.sideLeft
                } · ${
                  sagPrimary.facingDirection > 0
                    ? strings.facingRight
                    : strings.facingLeft
                }`}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {strings.sagittalExtensionLabel}
                </p>
                <p className="mt-0.5 text-2xl font-bold text-slate-900 tabular-nums-clinical dark:text-white">
                  {sagPrimary.extensionAngleDeg > 0
                    ? `+${sagPrimary.extensionAngleDeg.toFixed(1)}°`
                    : `${sagPrimary.extensionAngleDeg.toFixed(1)}°`}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {strings.sagittalInteriorLabel}
                </p>
                <p className="mt-0.5 text-2xl font-bold text-slate-800 tabular-nums-clinical dark:text-slate-100">
                  {`${sagPrimary.interiorAngleDeg.toFixed(1)}°`}
                </p>
              </div>
            </div>

            <div className="mt-4">
              <div className="relative h-3 w-full overflow-hidden rounded-full bg-gradient-to-r from-rose-200 via-emerald-300 to-amber-200 dark:from-rose-900/70 dark:via-emerald-700/70 dark:to-amber-800/70">
                {/* Normal zone marker (-2° to +5°) */}
                <span
                  className="absolute top-1/2 h-4 w-2 -translate-x-1/2 -translate-y-1/2 rounded-sm bg-slate-900 ring-2 ring-white dark:bg-white dark:ring-slate-900"
                  style={{ left: `${sagGaugePct}%` }}
                />
              </div>
              <div className="mt-1 flex justify-between text-[10px] text-slate-500 tabular-nums-clinical dark:text-slate-400">
                <span>-20°</span>
                <span>0°</span>
                <span>+5°</span>
                <span>+25°</span>
              </div>
            </div>

            {sagPrimary.borderlineHyperextension && (
              <p className="mt-2.5 flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-300">
                <Info className="h-3.5 w-3.5" />
                {strings.borderlineHyperext}
              </p>
            )}
          </div>
        )}
      </section>

      {/* PT Integration JSON Export Card */}
      <section className="clinical-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300">
              <FileJson className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {strings.exportTitle}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {strings.exportSubtitle}
              </p>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            id="btn-copy-pt-json"
            onClick={handleCopy}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-teal-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-teal-700 sm:flex-none"
          >
            {copied ? <Check className="h-4 w-4" /> : <ClipboardCopy className="h-4 w-4" />}
            {copied ? strings.copiedJson : strings.copyJson}
          </button>
          <button
            type="button"
            id="btn-download-pt-json"
            onClick={handleDownload}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700 sm:flex-none"
          >
            <Download className="h-4 w-4" />
            {strings.downloadJson}
          </button>
          <button
            type="button"
            id="btn-toggle-json-preview"
            onClick={() => setShowJsonPreview((v) => !v)}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-transparent px-2.5 py-2 text-xs font-semibold text-teal-700 transition hover:bg-teal-50 dark:text-teal-300 dark:hover:bg-teal-900/30"
          >
            {strings.toggleJsonPreview}
            {showJsonPreview ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        {showJsonPreview && (
          <pre
            data-testid="pt-json-preview"
            className="mt-3 max-h-60 overflow-auto rounded-lg border border-slate-200 bg-slate-950 p-3 text-[11px] leading-relaxed text-teal-100 dark:border-slate-700"
          >
            {jsonText}
          </pre>
        )}
      </section>
        </>
      )}

      {/* Posture Capture Checklist */}
      <section className="clinical-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowChecklist((v) => !v)}
          className="flex w-full items-center justify-between px-4 py-3 text-left text-sm font-bold text-slate-900 hover:bg-slate-50 dark:text-slate-100 dark:hover:bg-slate-800/60"
        >
          <span>{strings.checklistTitle}</span>
          {showChecklist ? (
            <ChevronUp className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          )}
        </button>
        {showChecklist && (
          <ul className="space-y-1.5 border-t border-slate-200/80 px-4 py-3 text-xs text-slate-600 dark:border-slate-700/70 dark:text-slate-300">
            {strings.checklistItems.map((item) => (
              <li key={item} className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-600 dark:text-teal-400" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};
