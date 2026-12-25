# BodyPose Assessment — Clinical Knee Screening & Motion Suite (v2.0)

Standalone **MediaPipe Pose Landmarker** clinical screening suite for 2D lower-limb alignment, Q-angle estimation, digital knee ROM goniometry, OARSI dynamic functional tests, and senior-friendly AI exercise coaching before integrating into `knee-oa-hep-monorepo`.

## Features (v2.0)

### 1. Static Alignment Screening (`Alignment`)
- **Pure Biomechanics Engine (`src/biomechanics/kneeAlignment.ts`)**
  - **Coronal Alignment / HKA-Proxy (Anterior View):** Signed deviation (`Hip → Knee → Ankle`) relative to `180°` for both legs (positive = **Genu Varus / O-leg**, negative = **Genu Valgus / X-leg**), classified as Neutral (`±3°`), Mild (`3°–7°`), Moderate (`7°–12°`), or Severe (`> 12°`).
  - **Pelvic / Hip Level Tilt:** Computes hip-line obliquity (`°`), higher side, and apparent LLD asymmetry cue (`>= 2°`).
  - **Q-Angle Calculation:** Auto-estimates ASIS and tibial tuberosity proxies from MediaPipe joint centers (`source: "estimated_pose"`) and upgrades to exact geometric vector angle (`ASIS → Patella` vs `Patella → Tibial Tuberosity`, `source: "calibrated_landmarks"`) when manual bony calibration pins are adjusted. Supports sex-specific normal reference bands (**Male `10°–14°`**, **Female `15°–17°`**).
  - **Sagittal View Alignment:** Supports `Auto / R / L` leg selection, detects facing direction from Heel → Foot Index, and computes signed knee extension angle (`+` flexion, `-` hyperextension) to screen **Normal (`-2°` to `+5°`)**, **Flexion Contracture (`> 5°` flexion)**, or **Genu Recurvatum (`> 5°` hyperextension)** with severity grading and borderline `2°–5°` hyperextension notice.
  - **Aspect Ratio Correction:** Scales normalized `x` coordinates by `width / height` before angle calculations to eliminate distortion on portrait/landscape photos.
- **3 Interactive Input Modes**
  1. **Demo Presets (Default):** Works immediately offline with 7 anatomical presets (`Normal Alignment`, `Genu Varus`, `Genu Valgus`, `Asymmetric Varus + Pelvic Tilt`, `Sagittal Flexion Contracture`, `Sagittal Genu Recurvatum`, `Supine Knee Flexion ROM`), dynamic lower-body silhouettes, angle arcs, and draggable pose/bony pins.
  2. **Upload Photo:** Drag or select a standing photo (`PNG`, `JPG`, `WebP`) -> runs local MediaPipe `PoseLandmarker` (`IMAGE` mode) -> overlays draggable calibration pins directly on top of the image. **Reset Pins** restores both original pose landmarks and manual bony calibration pins.
  3. **Live Webcam:** Real-time `getUserMedia` + MediaPipe `PoseLandmarker` (`VIDEO` mode) overlay with **Front/Rear Camera Switcher**, **Mirror Toggle** (visual-only CSS flip; landmarks stay unmirrored), **Capture Quality HUD** (`src/biomechanics/captureQuality.ts`: landmark visibility, framing, orientation, and device tilt check), and **15-frame Median Stabilized Capture** (plus Instant Capture fallback).
- **PDPA Face Blur:** Enabled by default on uploaded photos and live/captured webcam feeds using local face landmark masking (`extractFacePrivacyRegion`) with a toolbar toggle (`Face Blur On / Off`).
- **Multi-View Session Builder:** Save Anterior and Sagittal views into a single session, automatically merging ROM Goniometer and Dynamic Functional Test summaries into `buildCombinedPTSessionPayload` (`session_views`, `pt_arom_flex`, `pt_prom_flex`, `pt_extension_lag_deg`, `clinical_implications`, `functional_screening`).
- **Clinical HEP Implications Card:** Automatically derives bilingual precautions and `suggested_max_tier` guidance from alignment deformities, Q-angle, pelvic tilt, ROM limitations, dynamic FPPA valgus, and pelvic drop (`deriveClinicalImplications`).
- **Visit History & Before/After Ghost Overlay:** Persists up to 10 PDPA-safe numeric landmark snapshots in `localStorage` (`src/data/visitHistory.ts`, no photo blobs), displays signed metric deltas (`computeVisitDelta`), and renders a toggleable dashed violet baseline **Ghost Overlay** when viewing the same anatomical plane.
- **Print / PDF Report:** Built-in `@media print` stylesheet hides navigation/toolbars (`.no-print`), enforces crisp light printing contrast, and keeps clinical cards intact across page breaks.

### 2. Digital Knee ROM Goniometer (`ROM Goniometer`)
- Pure sagittal flexion/extension engine (`src/biomechanics/kneeRom.ts`) tracking live flexion angle, peak flexion, minimum extension, active arc, and terminal extension lag warnings (`5°–45°`).
- Supports **Interactive Sim** (`0°–140°` slider + quick presets `0°`, `12° Lag`, `85°`, `115°`, `132°`), **Static Photo**, and **Live Camera**.
- **Record AROM** / **Record PROM** sends measurements directly into the unified session (displaying an attached count badge on the `Alignment` navigation button).

### 3. OARSI Dynamic Functional Tests (`Functional Tests`)
- Pure functional screening engine (`src/biomechanics/dynamicTests.ts`) covering:
  - **30s Chair Stand Test (30s-CST):** Automated rep counter, trunk lean and hip shift cues, and age/sex-adjusted Jones & Rikli / CDC normative rating (`Below`, `Average`, `Above`).
  - **Dynamic Valgus & Trendelenburg Screening:** Real-time Frontal Plane Projection Angle (FPPA) tracking (`right`/`left`), pelvic drop angle, Trendelenburg flag, and risk grading (`Normal`, `Mild`, `Elevated`).
- Supports **Demo Simulation** (healthy vs weak quad; neutral vs valgus drop profiles) and **Live Webcam**, with **Attach to Session**.

### 4. Senior-Friendly AI Exercise Coach (`AI Coach`)
- High-contrast, large-target coaching interface (`src/biomechanics/exerciseCoach.ts`) for 4 Knee OA HEP movements (`Sit-to-Stand`, `Wall Mini Squat`, `Straight Leg Raise`, `Heel Slide`).
- Features **Practice Demo** (with deterministic fault injection toggle to preview corrective cues) & **Live Webcam**, giant rep counter, live form score, safety banner, guarded **Voice Coach** (`SpeechSynthesis`, default OFF, `en-US` / `th-TH`), and JSON session summary export.

### Clinical UX Controls
- Bilingual **EN / TH** toggle (211/211 key parity, zero Thai leakage in EN mode), **Light / Dark / System** theme switcher, **Male / Female** Q-angle reference selector, posture capture checklist, **Copy / Download PT JSON**, and **Print Report**.

## Architecture

```text
bodypose-assessment/
├── index.html                           # Inline SVG favicon, fonts, FOUC-free theme init
├── src/
│   ├── biomechanics/
│   │   ├── kneeAlignment.ts             # Pure static alignment, face mask, deltas, implications & combined PT payload
│   │   ├── kneeAlignment.test.ts        # Unit tests for coronal, sagittal, Q-angle, deltas & export
│   │   ├── captureQuality.ts            # Pure real-time visibility, framing, orientation & camera level checks
│   │   ├── captureQuality.test.ts       # Capture quality unit tests
│   │   ├── kneeRom.ts                   # Pure sagittal flexion/extension ROM goniometer & tracker
│   │   ├── kneeRom.test.ts              # ROM math unit tests across aspect ratios
│   │   ├── dynamicTests.ts              # Pure 30s-CST & Dynamic Valgus/Trendelenburg engines
│   │   ├── dynamicTests.test.ts         # Functional tests unit tests
│   │   ├── exerciseCoach.ts             # Pure 4-exercise HEP form coach & voice cue state machine
│   │   └── exerciseCoach.test.ts        # Exercise coach unit tests
│   ├── mediapipe/
│   │   └── poseService.ts               # Lazy PoseLandmarker loader (IMAGE/VIDEO, GPU -> CPU, env URL overrides)
│   ├── data/
│   │   ├── presets.ts                   # 7 realistic 33-point clinical pose presets
│   │   ├── visitHistory.ts              # PDPA-safe localStorage snapshot persistence (max 10 visits)
│   │   └── visitHistory.test.ts         # Visit history sanitization & persistence tests
│   ├── i18n/
│   │   └── translations.ts              # Complete EN / TH dictionary (211 keys) & AppSuiteTab type
│   ├── components/
│   │   ├── PoseStageOverlay.tsx         # Dynamic SVG, PDPA face mask, ghost overlay, Auto/R/L & draggable pins
│   │   ├── WebcamPanel.tsx              # Live tracking, camera switch, mirror, quality HUD & 15-frame median capture
│   │   ├── ResultsPanel.tsx             # Bilateral metrics, implications, session builder, visit deltas & print/JSON
│   │   ├── RomGoniometerPanel.tsx       # Interactive sagittal goniometer (Sim / Upload / Webcam)
│   │   ├── DynamicTestsPanel.tsx        # 30s-CST & Dynamic Valgus screening (Sim / Webcam)
│   │   └── ExerciseCoachPanel.tsx       # Senior-friendly AI Exercise Coach (Sim / Webcam + Voice Coach)
│   ├── App.tsx                          # 4-mode Clinical Suite shell, session & visit orchestration
│   ├── App.test.tsx                     # End-to-end UI workflow integration tests
│   └── index.css                        # Tailwind CSS v4 + light/dark medical-teal tokens & @media print rules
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

### Environment Variables (Optional Self-Hosting)

By default, `@mediapipe/tasks-vision` loads WASM runtime files from jsDelivr CDN and `pose_landmarker_full.task` from Google Cloud Storage only when **Upload Photo** or **Live Webcam** is invoked. For air-gapped or clinic-intranet deployments, copy `node_modules/@mediapipe/tasks-vision/wasm/` and the `.task` model file into `public/mediapipe/` and override:

```env
VITE_MEDIAPIPE_WASM_URL=/mediapipe/wasm
VITE_MEDIAPIPE_MODEL_URL=/mediapipe/pose_landmarker_full.task
```

> **Offline note:** If offline or behind a blocked CDN, **Demo Presets**, **ROM Interactive Sim**, **Functional Tests Demo Simulation**, **AI Coach Practice Demo**, and draggable landmark math remain 100% functional.

## Clinical Limitations & Disclaimer

This application provides **2D camera-based screening estimates only** and is **NOT** a diagnostic instrument:

1. **No substitute for imaging or goniometry:** Standing long-leg radiographs (for true Hip-Knee-Ankle mechanical axis) and handheld goniometric measurements remain the clinical gold standard.
2. **Joint-center vs bony landmarks:** MediaPipe Pose estimates hip and knee joint centers rather than palpated bony landmarks (`ASIS`, patellar center, tibial tuberosity). Always use **Calibrate Bony Pins** when screening Q-angle from photos.
3. **2D projection errors:** Camera tilt, lens distortion, rotation (patient turned obliquely), baggy clothing, and foot pronation/external rotation can skew 2D projected angles. Follow the built-in posture capture checklist and real-time Capture Quality HUD (2 m distance, knee-height camera, neutral stance).
4. **Local privacy (PDPA):** All image/video inference executes inside the user's browser; frames are never uploaded to an external server. Visit History persists numeric landmarks only (no photos or video frames), and face blur is enabled by default for uploaded photos and webcam feeds.

## Integrating Into `knee-oa-hep-monorepo`

1. **Move pure biomechanics math:** Copy `src/biomechanics/{kneeAlignment,captureQuality,kneeRom,dynamicTests,exerciseCoach}.ts` (and their tests) into `packages/core-engine/src/biomechanics/` — they have zero runtime dependencies and zero browser globals.
2. **Reuse `buildCombinedPTSessionPayload` / `toPTBaselineDeformityPayload`:** In `apps/pt-app`'s Assessment module, map the returned JSON directly into `PTBaselineAssessment`:
   - `pt_deformity` ← `payload.pt_deformity`
   - `pt_deformity_severity` ← `payload.pt_deformity_severity`
   - `pt_deformity_note` ← `payload.pt_deformity_note`
   - `pt_arom_flex` / `pt_prom_flex` / `pt_extension_lag_deg` ← combined session ROM fields
   - Optional detailed breakdown → `pt_exam_extra.pose_screening = payload`
3. **Mount MediaPipe modal as a lazy feature slot:** Only load `@mediapipe/tasks-vision` inside `apps/pt-app` when a clinician opens **"Launch Pose Alignment Screen"** so patient-facing `apps/client-app` keeps its fast lightweight bundle.
4. **Self-host WASM/model assets (optional):** Bundle `wasm/` and `pose_landmarker_full.task` in `apps/pt-app/public/mediapipe/` and set `VITE_MEDIAPIPE_WASM_URL` / `VITE_MEDIAPIPE_MODEL_URL` if clinic tablets operate with intermittent internet.
