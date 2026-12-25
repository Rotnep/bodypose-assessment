export type AppLanguage = "en" | "th";
export type ThemeMode = "light" | "dark" | "system";
export type InputMode = "preset" | "upload" | "webcam";
export type AppSuiteTab = "alignment" | "rom" | "dynamic" | "coach";

export interface UIStrings {
  appTitle: string;
  appSubtitle: string;
  langToggleLabel: string;
  themeLabel: string;
  themeLight: string;
  themeDark: string;
  themeSystem: string;
  sexLabel: string;
  sexFemale: string;
  sexMale: string;
  qRefShortMale: string;
  qRefShortFemale: string;
  modePreset: string;
  modeUpload: string;
  modeWebcam: string;
  viewPlaneLabel: string;
  viewAnterior: string;
  viewSagittal: string;
  presetPickerLabel: string;
  uploadTitle: string;
  uploadSubtitle: string;
  uploadButton: string;
  uploadReplace: string;
  detectingPose: string;
  lowVisibilityWarning: string;
  webcamStart: string;
  webcamStop: string;
  webcamCapture: string;
  webcamResume: string;
  webcamIdleTitle: string;
  webcamIdleBody: string;
  webcamTrackingBadge: string;
  webcamNoPose: string;
  webcamDelegateBadge: string;
  stageHintPreset: string;
  stageHintCalibrate: string;
  stageHintStatic: string;
  btnResetPins: string;
  btnEnableCalibration: string;
  btnDisableCalibration: string;
  btnShowArcs: string;
  btnShowSkeleton: string;
  patientOrientationAnterior: string;
  patientOrientationSagittal: string;
  pinLegendPose: string;
  pinLegendCalibrated: string;
  disclaimerTitle: string;
  disclaimerBody: string;
  resultsHeading: string;
  primaryAlignmentLabel: string;
  rightLegTitle: string;
  leftLegTitle: string;
  primarySagittalTitle: string;
  hkaProxyLabel: string;
  deviationLabel: string;
  qAngleLabel: string;
  referenceBandLabel: string;
  sourceEstimated: string;
  sourceCalibrated: string;
  pelvicTiltTitle: string;
  pelvicTiltLevel: string;
  pelvicTiltAsymmetry: string;
  higherSideLabel: string;
  sideLeft: string;
  sideRight: string;
  sideBilateral: string;
  sideLevel: string;
  clsNeutral: string;
  clsVarus: string;
  clsValgus: string;
  clsFlexionContracture: string;
  clsRecurvatum: string;
  clsNormalSagittal: string;
  borderlineHyperext: string;
  qNormal: string;
  qElevated: string;
  qDecreased: string;
  sevMild: string;
  sevModerate: string;
  sevSevere: string;
  sagittalExtensionLabel: string;
  sagittalInteriorLabel: string;
  facingRight: string;
  facingLeft: string;
  sagittalSideAuto: string;
  checklistTitle: string;
  checklistItems: string[];
  exportTitle: string;
  exportSubtitle: string;
  copyJson: string;
  copiedJson: string;
  downloadJson: string;
  toggleJsonPreview: string;
  errModelLoad: string;
  errCameraDenied: string;
  errCameraUnavailable: string;
  errNoPose: string;
  errDetectionFailed: string;
  awaitingPoseTitle: string;
  awaitingPoseBody: string;
  // Suite nav
  navAlignment: string;
  navRom: string;
  navDynamic: string;
  navCoach: string;
  // Privacy & sagittal
  btnFaceBlurOn: string;
  btnFaceBlurOff: string;
  sagittalSideLabel: string;
  sagittalSideAutoOpt: string;
  sagittalSideRightOpt: string;
  sagittalSideLeftOpt: string;
  // Webcam upgrades
  webcamSwitchCamera: string;
  webcamCameraRear: string;
  webcamCameraFront: string;
  webcamMirrorOn: string;
  webcamMirrorOff: string;
  webcamStabilizedCapture: string;
  webcamInstantCapture: string;
  webcamStabilizing: string;
  qualityLabel: string;
  qualityGood: string;
  qualityFair: string;
  qualityPoor: string;
  cameraLevelLabel: string;
  // Multi-View Session Builder
  sessionTitle: string;
  sessionSaveAnterior: string;
  sessionSaveSagittal: string;
  sessionClear: string;
  sessionViewAnterior: string;
  sessionViewSagittal: string;
  sessionViewRom: string;
  sessionViewFunctional: string;
  sessionSavedBadge: string;
  printReport: string;
  // Clinical HEP Implications
  implicationsTitle: string;
  implicationsSubtitle: string;
  suggestedCeilingLabel: string;
  // Visit History & Before/After
  visitsTitle: string;
  visitSaveBtn: string;
  visitCompareLabel: string;
  visitCompareNone: string;
  visitGhostToggle: string;
  visitEmpty: string;
  visitDelete: string;
  visitDeltaTitle: string;
  // ROM Goniometer
  romTitle: string;
  romSubtitle: string;
  romModeSim: string;
  romModeUpload: string;
  romModeWebcam: string;
  romLiveAngle: string;
  romPeakFlexion: string;
  romMinExtension: string;
  romActiveArc: string;
  romRecordArom: string;
  romRecordProm: string;
  romResetPeak: string;
  romExtensionLagWarn: string;
  romBenchSevere: string;
  romBenchMinimal: string;
  romBenchGood: string;
  romBenchFull: string;
  romSliderLabel: string;
  romSentToSession: string;
  // Dynamic Functional Tests
  dynTitle: string;
  dynSubtitle: string;
  dynTestChairStand: string;
  dynTestValgus: string;
  dynSourceSim: string;
  dynSourceWebcam: string;
  dynStart: string;
  dynPause: string;
  dynReset: string;
  dynProfileHealthy: string;
  dynProfileWeakQuad: string;
  dynProfileNeutralSquat: string;
  dynProfileValgusDrop: string;
  dynRepsLabel: string;
  dynTimerLabel: string;
  dynTrunkLeanLabel: string;
  dynHipShiftLabel: string;
  dynNormativeLabel: string;
  dynNormBelow: string;
  dynNormAvg: string;
  dynNormAbove: string;
  dynFppaRight: string;
  dynFppaLeft: string;
  dynPelvicDrop: string;
  dynTrendelenburgFlag: string;
  dynRiskNormal: string;
  dynRiskMild: string;
  dynRiskElevated: string;
  dynAttachSession: string;
  dynAttachedBadge: string;
  dynAgeLabel: string;
  // Senior-Friendly AI Exercise Coach
  coachTitle: string;
  coachSubtitle: string;
  coachVoiceOn: string;
  coachVoiceOff: string;
  coachSourceSim: string;
  coachSourceWebcam: string;
  coachInjectError: string;
  coachNormalForm: string;
  coachRepsProgress: string;
  coachFormScore: string;
  coachPeakAngle: string;
  coachWarningsCount: string;
  coachStart: string;
  coachPause: string;
  coachReset: string;
  coachCopySummary: string;
  coachSafetyBanner: string;
}

export const STRINGS: Record<AppLanguage, UIStrings> = {
  en: {
    appTitle: "Knee Alignment & Q-Angle Screening",
    appSubtitle: "MediaPipe Pose Landmarker Clinical Prototype",
    langToggleLabel: "Language",
    themeLabel: "Theme",
    themeLight: "Light",
    themeDark: "Dark",
    themeSystem: "System",
    sexLabel: "Q-Angle Ref",
    sexFemale: "Female",
    sexMale: "Male",
    qRefShortMale: "Male 10°–14°",
    qRefShortFemale: "Female 15°–17°",
    modePreset: "Demo Presets",
    modeUpload: "Upload Photo",
    modeWebcam: "Live Webcam",
    viewPlaneLabel: "View",
    viewAnterior: "Anterior (Front)",
    viewSagittal: "Sagittal (Side)",
    presetPickerLabel: "Sample Standing Presets",
    uploadTitle: "Upload a standing lower-body photo",
    uploadSubtitle: "PNG, JPG, or WebP. Processing runs locally in your browser via MediaPipe.",
    uploadButton: "Choose Photo",
    uploadReplace: "Replace Photo",
    detectingPose: "Loading MediaPipe model and detecting landmarks...",
    lowVisibilityWarning:
      "Low landmark visibility detected. Ensure both hips, knees, and ankles are unoccluded in frame.",
    webcamStart: "Start Camera",
    webcamStop: "Stop Camera",
    webcamCapture: "Capture Snapshot & Calibrate",
    webcamResume: "Resume Live Feed",
    webcamIdleTitle: "Live standing posture camera",
    webcamIdleBody:
      "Stand 2 m from the camera at knee height with feet hip-width apart. Video stays on-device.",
    webcamTrackingBadge: "Live tracking",
    webcamNoPose: "Step back until hips, knees, and ankles are visible",
    webcamDelegateBadge: "Delegate",
    stageHintPreset:
      "Drag Hip, Knee, or Ankle pins to simulate alignment changes in real time.",
    stageHintCalibrate:
      "Drag ASIS, Patella, or Tibial Tuberosity pins to switch Q-angle to calibrated bony landmarks.",
    stageHintStatic:
      "Use bony calibration pins to refine Q-angle against palpated anatomical landmarks.",
    btnResetPins: "Reset Pins",
    btnEnableCalibration: "Calibrate Bony Pins",
    btnDisableCalibration: "Using Bony Pins",
    btnShowArcs: "Angle Arcs",
    btnShowSkeleton: "Skeleton",
    patientOrientationAnterior: "Patient facing camera: viewer-left = Right (R), viewer-right = Left (L)",
    patientOrientationSagittal: "Side profile view: screening knee extension angle relative to neutral 0°",
    pinLegendPose: "Pose Joint",
    pinLegendCalibrated: "Bony Pin (ASIS / Patella / TT)",
    disclaimerTitle: "Clinical Screening Notice",
    disclaimerBody:
      "This tool performs 2D camera-based alignment screening only. It is NOT a substitute for standing long-leg radiographs, handheld goniometry, or diagnosis by a licensed physical therapist.",
    resultsHeading: "Screening Results",
    primaryAlignmentLabel: "Primary Screening Classification",
    rightLegTitle: "Right Leg (R)",
    leftLegTitle: "Left Leg (L)",
    primarySagittalTitle: "Sagittal Knee Profile",
    hkaProxyLabel: "HKA-Proxy",
    deviationLabel: "Deviation vs 180°",
    qAngleLabel: "Q-Angle",
    referenceBandLabel: "Ref Range",
    sourceEstimated: "Estimated Pose",
    sourceCalibrated: "Calibrated Landmarks",
    pelvicTiltTitle: "Pelvic / Hip Level Tilt",
    pelvicTiltLevel: "Level pelvis (< 2°)",
    pelvicTiltAsymmetry: "Asymmetry cue (>= 2°): screen apparent LLD",
    higherSideLabel: "Higher side",
    sideLeft: "Left",
    sideRight: "Right",
    sideBilateral: "Bilateral",
    sideLevel: "Level",
    clsNeutral: "Neutral",
    clsVarus: "Genu Varus (O-Leg)",
    clsValgus: "Genu Valgus (X-Leg)",
    clsFlexionContracture: "Flexion Contracture",
    clsRecurvatum: "Genu Recurvatum",
    clsNormalSagittal: "Normal Extension",
    borderlineHyperext: "Borderline hyperextension (2°–5°)",
    qNormal: "Normal",
    qElevated: "Elevated",
    qDecreased: "Decreased",
    sevMild: "Mild",
    sevModerate: "Moderate",
    sevSevere: "Severe",
    sagittalExtensionLabel: "Extension Deviation",
    sagittalInteriorLabel: "Interior Knee Angle",
    facingRight: "Facing right",
    facingLeft: "Facing left",
    sagittalSideAuto: "Leg analyzed",
    checklistTitle: "Posture Capture Checklist",
    checklistItems: [
      "Place camera ~2 m away, perpendicular to patient plane",
      "Set lens height approximately level with the knees",
      "Ask patient to stand barefoot or flat-soled, weight evenly distributed",
      "Use unmirrored front view (anterior) or clean side profile (sagittal)",
      "Fitted shorts/leggings improve hip, knee, and ankle detection accuracy",
    ],
    exportTitle: "PT Baseline Integration JSON",
    exportSubtitle:
      "Compatible with knee-oa-hep-monorepo PTBaselineAssessment deformity fields.",
    copyJson: "Copy JSON",
    copiedJson: "Copied",
    downloadJson: "Download JSON",
    toggleJsonPreview: "Preview Payload",
    errModelLoad:
      "MediaPipe model failed to load (offline or blocked CDN). Demo Presets remain fully interactive.",
    errCameraDenied:
      "Camera permission was denied. Allow access in browser settings or use Upload Photo / Demo Presets.",
    errCameraUnavailable:
      "No accessible camera device detected. Switch to Upload Photo or Demo Presets.",
    errNoPose:
      "No standing pose detected. Ensure hips, knees, and ankles are clearly visible and well lit.",
    errDetectionFailed: "Pose detection failed for this image. Please try another standing photo.",
    awaitingPoseTitle: "Awaiting Pose Capture",
    awaitingPoseBody:
      "Upload a standing photo or start the camera and capture a snapshot to generate patient-specific screening metrics.",
    // Suite nav
    navAlignment: "Alignment",
    navRom: "ROM Goniometer",
    navDynamic: "Functional Tests",
    navCoach: "AI Coach",
    // Privacy & sagittal
    btnFaceBlurOn: "Face Blur On",
    btnFaceBlurOff: "Face Blur Off",
    sagittalSideLabel: "Leg Side",
    sagittalSideAutoOpt: "Auto",
    sagittalSideRightOpt: "Right (R)",
    sagittalSideLeftOpt: "Left (L)",
    // Webcam upgrades
    webcamSwitchCamera: "Switch Camera",
    webcamCameraRear: "Rear",
    webcamCameraFront: "Front",
    webcamMirrorOn: "Mirror On",
    webcamMirrorOff: "Mirror Off",
    webcamStabilizedCapture: "Stabilized Capture",
    webcamInstantCapture: "Instant Capture",
    webcamStabilizing: "Stabilizing frames...",
    qualityLabel: "Capture Quality",
    qualityGood: "Good",
    qualityFair: "Fair",
    qualityPoor: "Poor",
    cameraLevelLabel: "Level",
    // Multi-View Session Builder
    sessionTitle: "Multi-View Session",
    sessionSaveAnterior: "Save Anterior",
    sessionSaveSagittal: "Save Sagittal",
    sessionClear: "Clear Session",
    sessionViewAnterior: "Anterior",
    sessionViewSagittal: "Sagittal",
    sessionViewRom: "ROM",
    sessionViewFunctional: "Functional",
    sessionSavedBadge: "Saved",
    printReport: "Print Report",
    // Clinical HEP Implications
    implicationsTitle: "Clinical HEP Implications",
    implicationsSubtitle:
      "Automated precautions derived from screening alignment, ROM, and dynamic cues.",
    suggestedCeilingLabel: "Suggested Ceiling",
    // Visit History & Before/After
    visitsTitle: "Visit History",
    visitSaveBtn: "Save Visit",
    visitCompareLabel: "Compare With",
    visitCompareNone: "No comparison",
    visitGhostToggle: "Ghost Overlay",
    visitEmpty:
      "No saved visits yet. Save a PDPA-safe landmark snapshot to track progress over time.",
    visitDelete: "Delete",
    visitDeltaTitle: "Change vs Baseline",
    // ROM Goniometer
    romTitle: "Knee ROM Goniometer",
    romSubtitle:
      "Measure sagittal knee flexion, peak active arc, and terminal extension lag.",
    romModeSim: "Interactive Sim",
    romModeUpload: "Static Photo",
    romModeWebcam: "Live Camera",
    romLiveAngle: "Live Flexion",
    romPeakFlexion: "Peak Flexion",
    romMinExtension: "Min Extension",
    romActiveArc: "Active Arc",
    romRecordArom: "Record AROM",
    romRecordProm: "Record PROM",
    romResetPeak: "Reset Peak",
    romExtensionLagWarn:
      "Extension lag detected (5°–45° flexion): screen quadriceps control or flexion tightness.",
    romBenchSevere: "Severely Limited (<90°)",
    romBenchMinimal: "Minimal Functional (90°–109°)",
    romBenchGood: "Good Functional (110°–124°)",
    romBenchFull: "Full Functional (≥125°)",
    romSliderLabel: "Simulated Knee Flexion",
    romSentToSession: "Sent to session",
    // Dynamic Functional Tests
    dynTitle: "Dynamic Functional Tests",
    dynSubtitle:
      "30-Second Chair Stand (30s-CST) and Dynamic Knee Valgus / Trendelenburg screening.",
    dynTestChairStand: "30s Chair Stand",
    dynTestValgus: "Dynamic Valgus Screen",
    dynSourceSim: "Demo Motion",
    dynSourceWebcam: "Live Camera",
    dynStart: "Start Test",
    dynPause: "Pause",
    dynReset: "Reset",
    dynProfileHealthy: "Healthy Pace",
    dynProfileWeakQuad: "Weak Quad Pattern",
    dynProfileNeutralSquat: "Neutral Control",
    dynProfileValgusDrop: "Valgus + Pelvic Drop",
    dynRepsLabel: "Completed Reps",
    dynTimerLabel: "Elapsed Time",
    dynTrunkLeanLabel: "Peak Trunk Lean",
    dynHipShiftLabel: "Hip Shift Asymmetry",
    dynNormativeLabel: "Normative Band",
    dynNormBelow: "Below Average",
    dynNormAvg: "Average",
    dynNormAbove: "Above Average",
    dynFppaRight: "Right FPPA",
    dynFppaLeft: "Left FPPA",
    dynPelvicDrop: "Max Pelvic Drop",
    dynTrendelenburgFlag: "Trendelenburg cue (≥4°)",
    dynRiskNormal: "Low Risk (<10°)",
    dynRiskMild: "Mild Risk (10°–15°)",
    dynRiskElevated: "Elevated Risk (>15°)",
    dynAttachSession: "Attach to Session",
    dynAttachedBadge: "Attached",
    dynAgeLabel: "Age",
    // Senior-Friendly AI Exercise Coach
    coachTitle: "Senior AI Exercise Coach",
    coachSubtitle:
      "Guided Knee OA home exercise form cues with optional bilingual voice feedback.",
    coachVoiceOn: "Voice On",
    coachVoiceOff: "Voice Off",
    coachSourceSim: "Demo Guide",
    coachSourceWebcam: "Live Camera",
    coachInjectError: "Simulate Form Error",
    coachNormalForm: "Good Form",
    coachRepsProgress: "Reps Progress",
    coachFormScore: "Form Score",
    coachPeakAngle: "Peak Angle",
    coachWarningsCount: "Form Cues",
    coachStart: "Start Set",
    coachPause: "Pause Set",
    coachReset: "Reset Set",
    coachCopySummary: "Copy Summary",
    coachSafetyBanner:
      "Stop immediately if you feel sharp joint pain, dizziness, or instability. Exercise near a sturdy chair or wall.",
  },
  th: {
    appTitle: "คัดกรองแนวข้อเข่าและมุม Q-Angle",
    appSubtitle: "ต้นแบบทางคลินิกด้วย MediaPipe Pose Landmarker",
    langToggleLabel: "ภาษา",
    themeLabel: "ธีม",
    themeLight: "สว่าง",
    themeDark: "มืด",
    themeSystem: "ตามระบบ",
    sexLabel: "เกณฑ์ Q-Angle",
    sexFemale: "หญิง",
    sexMale: "ชาย",
    qRefShortMale: "ชาย 10°–14°",
    qRefShortFemale: "หญิง 15°–17°",
    modePreset: "โหมดทดลอง",
    modeUpload: "อัปโหลดรูปภาพ",
    modeWebcam: "กล้องสด",
    viewPlaneLabel: "มุมมอง",
    viewAnterior: "ด้านหน้า (Anterior)",
    viewSagittal: "ด้านข้าง (Sagittal)",
    presetPickerLabel: "กรณีตัวอย่างท่ายืน",
    uploadTitle: "อัปโหลดรูปถ่ายท่ายืนเห็นช่วงล่างชัดเจน",
    uploadSubtitle: "รองรับ PNG, JPG หรือ WebP ประมวลผลบนเบราว์เซอร์ของคุณเท่านั้น",
    uploadButton: "เลือกรูปภาพ",
    uploadReplace: "เปลี่ยนรูปภาพ",
    detectingPose: "กำลังโหลดโมเดล MediaPipe และตรวจจับจุดข้อต่อ...",
    lowVisibilityWarning:
      "ค่าความชัดเจนของจุดข้อต่ำ กรุณาตรวจสอบให้เห็นสะโพก เข่า และข้อเท้าครบทั้งสองข้าง",
    webcamStart: "เปิดกล้อง",
    webcamStop: "ปิดกล้อง",
    webcamCapture: "บันทึกภาพและปรับหมุด",
    webcamResume: "กลับไปกล้องสด",
    webcamIdleTitle: "กล้องคัดกรองท่ายืนแบบสด",
    webcamIdleBody:
      "ยืนห่างกล้องประมาณ 2 เมตร ระดับกล้องสูงเท่าเข่า ภาพวิดีโอจะไม่ถูกส่งออกนอกเครื่อง",
    webcamTrackingBadge: "กำลังติดตามสด",
    webcamNoPose: "ถอยห่างจนเห็นสะโพก เข่า และข้อเท้าครบทั้งภาพ",
    webcamDelegateBadge: "เอนจิน",
    stageHintPreset:
      "ลากหมุดสะโพก เข่า หรือข้อเท้า เพื่อจำลองการเปลี่ยนแปลงมุมได้ทันที",
    stageHintCalibrate:
      "ลากหมุด ASIS, ลูกสะบ้า หรือ Tibial Tuberosity เพื่อคำนวณ Q-Angle จากจุดกระดูกจริง",
    stageHintStatic:
      "เปิดโหมดปรับหมุดกระดูกเพื่อปรับตำแหน่งให้ตรงกับจุดคลำทางกายวิภาค",
    btnResetPins: "รีเซ็ตหมุด",
    btnEnableCalibration: "ปรับหมุดกระดูก",
    btnDisableCalibration: "ใช้หมุดกระดูกอยู่",
    btnShowArcs: "เส้นโค้งมุม",
    btnShowSkeleton: "โครงกระดูก",
    patientOrientationAnterior: "หันหน้าเข้ากล้อง: ด้านซ้ายจอ = ขาขวา (R), ด้านขวาจอ = ขาซ้าย (L)",
    patientOrientationSagittal: "ภาพด้านข้าง: ประเมินมุมเหยียดเข่าเทียบแนวตรง 0°",
    pinLegendPose: "จุดข้อจากท่าทาง",
    pinLegendCalibrated: "หมุดกระดูก (ASIS / Patella / TT)",
    disclaimerTitle: "คำเตือนการคัดกรองทางคลินิก",
    disclaimerBody:
      "เครื่องมือนี้เป็นการคัดกรองเบื้องต้นจากภาพถ่าย 2 มิติเท่านั้น ไม่สามารถใช้แทนภาพเอกซเรย์ขายาว การวัดด้วยโกนิโอมิเตอร์ หรือการวินิจฉัยโดยนักกายภาพบำบัดวิชาชีพได้",
    resultsHeading: "ผลการคัดกรองเบื้องต้น",
    primaryAlignmentLabel: "ผลการจำแนกแนวขาหลัก",
    rightLegTitle: "ขาขวา (R)",
    leftLegTitle: "ขาซ้าย (L)",
    primarySagittalTitle: "แนวข้อเข่าด้านข้าง",
    hkaProxyLabel: "มุม HKA-Proxy",
    deviationLabel: "เบี่ยงเบนจาก 180°",
    qAngleLabel: "มุม Q-Angle",
    referenceBandLabel: "เกณฑ์อ้างอิง",
    sourceEstimated: "ประมาณจากจุดท่าทาง",
    sourceCalibrated: "ปรับหมุดกระดูกแล้ว",
    pelvicTiltTitle: "ระดับเชิงกราน / สะโพก",
    pelvicTiltLevel: "ระดับเชิงกรานสมดุล (< 2°)",
    pelvicTiltAsymmetry: "พบความเอียง (>= 2°): ควรคัดกรองความยาวขา",
    higherSideLabel: "ด้านที่สูงกว่า",
    sideLeft: "ซ้าย",
    sideRight: "ขวา",
    sideBilateral: "ทั้งสองข้าง",
    sideLevel: "สมดุล",
    clsNeutral: "แนวปกติ (Neutral)",
    clsVarus: "เข่าโก่ง / ขา O (Varus)",
    clsValgus: "เข่ากาง / ขา X (Valgus)",
    clsFlexionContracture: "ข้อเข่างอติด (Flexion Contracture)",
    clsRecurvatum: "เข่าแอ่นหลัง (Recurvatum)",
    clsNormalSagittal: "แนวเหยียดเข่าปกติ",
    borderlineHyperext: "เริ่มแอ่นเล็กน้อย (2°–5°)",
    qNormal: "ปกติ",
    qElevated: "สูงกว่าเกณฑ์",
    qDecreased: "ต่ำกว่าเกณฑ์",
    sevMild: "เล็กน้อย",
    sevModerate: "ปานกลาง",
    sevSevere: "รุนแรง",
    sagittalExtensionLabel: "มุมเหยียดเข่า",
    sagittalInteriorLabel: "มุมภายในข้อเข่า",
    facingRight: "หันขวา",
    facingLeft: "หันซ้าย",
    sagittalSideAuto: "ขาที่ประเมิน",
    checklistTitle: "เช็กลิสต์การถ่ายภาพท่ายืน",
    checklistItems: [
      "วางกล้องห่างผู้ป่วยประมาณ 2 เมตร และตั้งฉากกับระนาบตัว",
      "ปรับระดับความสูงเลนส์ให้อยู่ใกล้เคียงระดับข้อเข่า",
      "ให้ผู้ป่วยยืนเท้าเปล่าหรือรองเท้าพื้นเรียบ ลงน้ำหนักสองข้างเท่ากัน",
      "ใช้ภาพด้านหน้าตรงแบบไม่กลับด้าน หรือภาพด้านข้างเต็มตัว",
      "สวมกางเกงพอดีตัวเพื่อช่วยให้ตรวจจับสะโพก เข่า และข้อเท้าได้แม่นยำขึ้น",
    ],
    exportTitle: "ส่งออก JSON สำหรับเชื่อมต่อระบบ PT",
    exportSubtitle:
      "รองรับฟิลด์ความผิดรูปใน PTBaselineAssessment ของ knee-oa-hep-monorepo",
    copyJson: "คัดลอก JSON",
    copiedJson: "คัดลอกแล้ว",
    downloadJson: "ดาวน์โหลด JSON",
    toggleJsonPreview: "ดูตัวอย่าง JSON",
    errModelLoad:
      "ไม่สามารถโหลดโมเดล MediaPipe ได้ (ออฟไลน์หรือ CDN ถูกบล็อก) แต่โหมดทดลองยังใช้งานได้ครบ",
    errCameraDenied:
      "ไม่ได้รับอนุญาตให้ใช้กล้อง กรุณาเปิดสิทธิ์หรือสลับไปใช้อัปโหลดรูปภาพ / โหมดทดลอง",
    errCameraUnavailable:
      "ไม่พบกล้องที่ใช้งานได้ กรุณาสลับไปใช้อัปโหลดรูปภาพ / โหมดทดลอง",
    errNoPose:
      "ตรวจไม่พบท่ายืนในภาพ กรุณาจัดเฟรมให้เห็นสะโพก เข่า และข้อเท้าชัดเจนในที่แสงเพียงพอ",
    errDetectionFailed: "เกิดข้อผิดพลาดในการตรวจจับท่าทาง กรุณาลองรูปภาพท่ายืนอื่น",
    awaitingPoseTitle: "รอการจับภาพท่ายืน",
    awaitingPoseBody:
      "อัปโหลดรูปภาพท่ายืน หรือเปิดกล้องสดเพื่อให้ระบบตรวจจับจุดข้อต่อและแสดงผลคัดกรองเฉพาะบุคคล",
    // Suite nav
    navAlignment: "แนวข้อเข่า",
    navRom: "วัดมุมข้อเข่า (ROM)",
    navDynamic: "ทดสอบสมรรถนะ",
    navCoach: "โค้ชออกกำลังกาย",
    // Privacy & sagittal
    btnFaceBlurOn: "เบลอใบหน้า: เปิด",
    btnFaceBlurOff: "เบลอใบหน้า: ปิด",
    sagittalSideLabel: "ข้างที่ประเมิน",
    sagittalSideAutoOpt: "อัตโนมัติ",
    sagittalSideRightOpt: "ขวา (R)",
    sagittalSideLeftOpt: "ซ้าย (L)",
    // Webcam upgrades
    webcamSwitchCamera: "สลับกล้อง",
    webcamCameraRear: "กล้องหลัง",
    webcamCameraFront: "กล้องหน้า",
    webcamMirrorOn: "กลับภาพ: เปิด",
    webcamMirrorOff: "กลับภาพ: ปิด",
    webcamStabilizedCapture: "จับภาพแบบนิ่ง (Median)",
    webcamInstantCapture: "จับภาพทันที",
    webcamStabilizing: "กำลังรวบรวมเฟรมให้นิ่ง...",
    qualityLabel: "คุณภาพภาพ",
    qualityGood: "ดี",
    qualityFair: "พอใช้",
    qualityPoor: "ต้องปรับตำแหน่ง",
    cameraLevelLabel: "ระดับกล้อง",
    // Multi-View Session Builder
    sessionTitle: "บันทึกการประเมินหลายมุม",
    sessionSaveAnterior: "บันทึกด้านหน้า",
    sessionSaveSagittal: "บันทึกด้านข้าง",
    sessionClear: "ล้างข้อมูลรอบนี้",
    sessionViewAnterior: "ด้านหน้า",
    sessionViewSagittal: "ด้านข้าง",
    sessionViewRom: "มุมข้อเข่า (ROM)",
    sessionViewFunctional: "สมรรถนะ",
    sessionSavedBadge: "บันทึกแล้ว",
    printReport: "พิมพ์รายงาน",
    // Clinical HEP Implications
    implicationsTitle: "ข้อพิจารณาสำหรับโปรแกรมออกกำลังกาย (HEP)",
    implicationsSubtitle:
      "ข้อควรระวังเบื้องต้นจากแนวข้อเข่า มุมการเคลื่อนไหว และการทดสอบสมรรถนะ",
    suggestedCeilingLabel: "ระดับความยากแนะนำสูงสุด",
    // Visit History & Before/After
    visitsTitle: "ประวัติการตรวจ",
    visitSaveBtn: "บันทึกครั้งนี้",
    visitCompareLabel: "เปรียบเทียบกับ",
    visitCompareNone: "ไม่เปรียบเทียบ",
    visitGhostToggle: "ซ้อนโครงร่างเดิม",
    visitEmpty:
      "ยังไม่มีประวัติการตรวจ บันทึกเฉพาะพิกัดจุดข้อต่อ (ไม่เก็บรูปถ่าย) เพื่อติดตามผลครั้งถัดไป",
    visitDelete: "ลบ",
    visitDeltaTitle: "การเปลี่ยนแปลงเทียบครั้งก่อน",
    // ROM Goniometer
    romTitle: "โกนิโอมิเตอร์วัดมุมข้อเข่า (ROM)",
    romSubtitle:
      "วัดมุมงอเข่าด้านข้าง ค่าสูงสุด-ต่ำสุด และภาวะเหยียดเข่าไม่สุด",
    romModeSim: "จำลองการงอเข่า",
    romModeUpload: "ภาพนิ่ง",
    romModeWebcam: "กล้องสด",
    romLiveAngle: "มุมงอปัจจุบัน",
    romPeakFlexion: "งอสูงสุด",
    romMinExtension: "เหยียดได้สุด",
    romActiveArc: "ช่วงมุมที่ทำได้",
    romRecordArom: "บันทึก AROM",
    romRecordProm: "บันทึก PROM",
    romResetPeak: "รีเซ็ตค่าสูงสุด",
    romExtensionLagWarn:
      "พบเหยียดเข่าไม่สุด (5°–45°): ควรตรวจกำลังกล้ามเนื้อต้นขาหน้าหรือการตึงตัวของข้อ",
    romBenchSevere: "จำกัดมาก (<90°)",
    romBenchMinimal: "ใช้งานขั้นต่ำ (90°–109°)",
    romBenchGood: "ใช้งานได้ดี (110°–124°)",
    romBenchFull: "งอได้เต็มช่วง (≥125°)",
    romSliderLabel: "ปรับมุมงอเข่าจำลอง",
    romSentToSession: "ส่งเข้าบันทึกแล้ว",
    // Dynamic Functional Tests
    dynTitle: "ทดสอบสมรรถนะการเคลื่อนไหว",
    dynSubtitle:
      "ทดสอบลุก-นั่ง 30 วินาที (30s-CST) และคัดกรองเข่าหุบเข้าใน/เชิงกรานเอียงขณะเคลื่อนไหว",
    dynTestChairStand: "ลุก-นั่ง 30 วินาที",
    dynTestValgus: "คัดกรองเข่าหุบ (FPPA)",
    dynSourceSim: "ภาพเคลื่อนไหวจำลอง",
    dynSourceWebcam: "กล้องสด",
    dynStart: "เริ่มทดสอบ",
    dynPause: "พักชั่วคราว",
    dynReset: "เริ่มใหม่",
    dynProfileHealthy: "จังหวะปกติแข็งแรง",
    dynProfileWeakQuad: "รูปแบบต้นขาอ่อนแรง",
    dynProfileNeutralSquat: "ควบคุมแนวเข่าตรง",
    dynProfileValgusDrop: "เข่าหุบ + เชิงกรานตก",
    dynRepsLabel: "จำนวนครั้ง",
    dynTimerLabel: "เวลาที่ใช้",
    dynTrunkLeanLabel: "ลำตัวโน้มสูงสุด",
    dynHipShiftLabel: "การถ่ายน้ำหนักเอียง",
    dynNormativeLabel: "เทียบเกณฑ์อายุ",
    dynNormBelow: "ต่ำกว่าเกณฑ์",
    dynNormAvg: "อยู่ในเกณฑ์เฉลี่ย",
    dynNormAbove: "สูงกว่าเกณฑ์",
    dynFppaRight: "มุมเข่าหุบขวา (FPPA)",
    dynFppaLeft: "มุมเข่าหุบซ้าย (FPPA)",
    dynPelvicDrop: "เชิงกรานตกสูงสุด",
    dynTrendelenburgFlag: "สัญญาณ Trendelenburg (≥4°)",
    dynRiskNormal: "ความเสี่ยงต่ำ (<10°)",
    dynRiskMild: "ความเสี่ยงเล็กน้อย (10°–15°)",
    dynRiskElevated: "ความเสี่ยงสูง (>15°)",
    dynAttachSession: "แนบกับรายงานรอบนี้",
    dynAttachedBadge: "แนบแล้ว",
    dynAgeLabel: "อายุ",
    // Senior-Friendly AI Exercise Coach
    coachTitle: "โค้ชออกกำลังกายสำหรับผู้สูงอายุ",
    coachSubtitle:
      "แนะนำท่ากายภาพเข่าเสื่อมทีละขั้น พร้อมเสียงแจ้งเตือนสองภาษา",
    coachVoiceOn: "เสียงแนะนำ: เปิด",
    coachVoiceOff: "เสียงแนะนำ: ปิด",
    coachSourceSim: "สาธิตอัตโนมัติ",
    coachSourceWebcam: "กล้องสด",
    coachInjectError: "จำลองท่าทางผิด",
    coachNormalForm: "ท่าทางถูกต้อง",
    coachRepsProgress: "ความคืบหน้า",
    coachFormScore: "คะแนนท่าทาง",
    coachPeakAngle: "มุมสูงสุด",
    coachWarningsCount: "จำนวนคำเตือน",
    coachStart: "เริ่มฝึก",
    coachPause: "พักการฝึก",
    coachReset: "ตั้งค่าใหม่",
    coachCopySummary: "คัดลอกสรุปผล",
    coachSafetyBanner:
      "หยุดฝึกทันทีหากมีอาการปวดข้อแหลม วิงเวียน หรือเสียการทรงตัว ควรฝึกใกล้เก้าอี้มั่นคงหรือผนัง",
  },
};
