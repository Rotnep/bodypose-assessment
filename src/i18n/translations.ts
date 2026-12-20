export type AppLanguage = "en" | "th";
export type ThemeMode = "light" | "dark" | "system";
export type InputMode = "preset" | "upload" | "webcam";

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
  },
};
