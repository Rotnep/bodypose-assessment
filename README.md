# BodyPose Assessment — Knee Alignment & Q-Angle Screening Demo

Standalone **MediaPipe Pose Landmarker** prototype for 2D lower-limb alignment screening, Q-angle estimation, pelvic level tilt assessment, and sagittal knee extension screening before integrating into `knee-oa-hep-monorepo`.

## Features

- **Pure Biomechanics Engine (`src/biomechanics/kneeAlignment.ts`)**
  - **Coronal Alignment / HKA-Proxy (Anterior View):** Signed deviation (`Hip → Knee → Ankle`) relative to `180°` for both legs (positive = **Genu Varus / O-leg**, negative = **Genu Valgus / X-leg**), classified as Neutral (`±3°`), Mild (`3°–7°`), Moderate (`7°–12°`), or Severe (`> 12°`).
  - **Pelvic / Hip Level Tilt:** Computes hip-line obliquity (`°`), higher side, and apparent LLD asymmetry cue (`>= 2°`).
  - **Q-Angle Calculation:** Auto-estimates ASIS and tibial tuberosity proxies from MediaPipe joint centers (`source: "estimated_pose"`) and upgrades to exact geometric vector angle (`ASIS → Patella` vs `Patella → Tibial Tuberosity`, `source: "calibrated_landmarks"`) when manual bony calibration pins are adjusted. Supports sex-specific normal reference bands (**Male `10°–14°`**, **Female `15°–17°`**).
  - **Sagittal View Alignment:** Detects facing direction from Heel → Foot Index and computes signed knee extension angle (`+` flexion, `-` hyperextension) to screen **Normal (`-2°` to `+5°`)**, **Flexion Contracture (`> 5°` flexion)**, or **Genu Recurvatum (`> 5°` hyperextension)** with severity grading and borderline `2°–5°` hyperextension notice.
  - **Aspect Ratio Correction:** Scales normalized `x` coordinates by `width / height` before angle calculations to eliminate distortion on portrait/landscape photos.
  - **PT Integration Export (`toPTBaselineDeformityPayload`):** Outputs `PTBaselineAssessment`-compatible fields (`pt_deformity`, `pt_deformity_severity`, `pt_deformity_note`, `pt_lld_cue`) plus full bilateral `left` and `right` JSON metrics.
- **3 Interactive Input Modes**
  1. **Demo Presets (Default):** Works immediately offline with 5 anatomical standing presets (`Normal Alignment`, `Genu Varus`, `Genu Valgus`, `Asymmetric Varus + Pelvic Tilt`, `Sagittal Flexion Contracture`), dynamic lower-body silhouettes, angle arcs, and draggable pose/bony pins.
  2. **Upload Photo:** Drag or select a standing photo (`PNG`, `JPG`, `WebP`) -> runs local MediaPipe `PoseLandmarker` (`IMAGE` mode) -> overlays draggable calibration pins directly on top of the image.
  3. **Live Webcam:** Real-time `getUserMedia` + MediaPipe `PoseLandmarker` (`VIDEO` mode) overlay with **Capture Snapshot & Calibrate**.
- **Clinical UX Controls:** Bilingual **EN / TH** toggle (zero Thai leakage in EN mode), **Light / Dark / System** theme switcher, **Male / Female** Q-angle reference selector, posture capture checklist, and **Copy / Download PT JSON**.

## Architecture

```text
bodypose-assessment/
├── index.html                           # Inline SVG favicon, fonts, FOUC-free theme init
├── src/
│   ├── biomechanics/
│   │   ├── kneeAlignment.ts             # Pure deterministic clinical math & PT payload exporter
│   │   └── kneeAlignment.test.ts        # Unit tests for coronal, sagittal, Q-angle, & export
│   ├── mediapipe/
│   │   └── poseService.ts               # Lazy PoseLandmarker loader (IMAGE/VIDEO, GPU -> CPU fallback)
│   ├── data/
│   │   └── presets.ts                   # 5 realistic 33-point standing pose presets
│   ├── i18n/
│   │   └── translations.ts              # Complete EN / TH string dictionary
│   ├── components/
│   │   ├── PoseStageOverlay.tsx         # Dynamic anatomical SVG + draggable pose/bony pins
│   │   ├── WebcamPanel.tsx              # Real-time webcam tracking + snapshot capture
│   │   └── ResultsPanel.tsx             # Bilateral metrics, gauges, checklist, & JSON export
│   ├── App.tsx                          # Main 2-column responsive screening workspace
│   ├── App.test.tsx                     # UI workflow integration tests
│   └── index.css                        # Tailwind CSS v4 + light/dark medical-teal tokens
└── vite.config.ts                       # Vite + Vitest (jsdom) config
```

## Setup & Commands

```bash
npm install
npm run dev        # Starts dev server on http://localhost:5175
npm run typecheck  # Strict TypeScript check (tsc --noEmit)
npm test           # Runs Vitest unit + UI integration tests
npm run build      # Typechecks and builds production bundle into dist/
npm run preview    # Serves dist/ locally on port 5175
```

> **Offline note:** `@mediapipe/tasks-vision` loads WASM runtime files from jsDelivr CDN and `pose_landmarker_full.task` from Google Cloud Storage only when **Upload Photo** or **Live Webcam** is invoked. If offline or behind a blocked CDN, **Demo Presets** and draggable landmark math remain 100% functional. For fully air-gapped deployments, copy `node_modules/@mediapipe/tasks-vision/wasm/` and the `.task` model file into `public/mediapipe/`.

## Clinical Limitations & Disclaimer

This application provides **2D camera-based screening estimates only** and is **NOT** a diagnostic instrument:

1. **No substitute for imaging or goniometry:** Standing long-leg radiographs (for true Hip-Knee-Ankle mechanical axis) and handheld goniometric measurements remain the clinical gold standard.
2. **Joint-center vs bony landmarks:** MediaPipe Pose estimates hip and knee joint centers rather than palpated bony landmarks (`ASIS`, patellar center, tibial tuberosity). Always use **Calibrate Bony Pins** when screening Q-angle from photos.
3. **2D projection errors:** Camera tilt, lens distortion, rotation (patient turned obliquely), baggy clothing, and foot pronation/external rotation can skew 2D projected angles. Follow the built-in posture capture checklist (2 m distance, knee-height camera, neutral stance).
4. **Local privacy:** All image/video inference executes inside the user's browser; frames are never uploaded to an external server.

## Integrating Into `knee-oa-hep-monorepo`

1. **Move pure biomechanics math:** Copy `src/biomechanics/kneeAlignment.ts` (and its tests) into `packages/core-engine/src/biomechanics/kneeAlignment.ts` — it has zero runtime dependencies and zero browser globals.
2. **Reuse `toPTBaselineDeformityPayload`:** In `apps/pt-app`'s Assessment module, map the returned JSON directly into `PTBaselineAssessment`:
   - `pt_deformity` ← `payload.pt_deformity`
   - `pt_deformity_severity` ← `payload.pt_deformity_severity`
   - `pt_deformity_note` ← `payload.pt_deformity_note`
   - Optional detailed breakdown → `pt_exam_extra.pose_screening = payload`
3. **Mount MediaPipe modal as a lazy feature slot:** Only load `@mediapipe/tasks-vision` inside `apps/pt-app` when a clinician opens **"Launch Pose Alignment Screen"** so patient-facing `apps/client-app` keeps its fast lightweight bundle.
4. **Self-host WASM/model assets (optional):** Bundle `wasm/` and `pose_landmarker_full.task` in `apps/pt-app/public/mediapipe/` if clinic tablets operate with intermittent internet.
