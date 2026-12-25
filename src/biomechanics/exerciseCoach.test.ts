import { describe, expect, it } from "vitest";
import {
  COACH_EXERCISES,
  buildCoachSessionSummary,
  createCoachState,
  generateExerciseCoachFrame,
  stepCoachFrame,
  type CoachExerciseId,
  type CoachWarningCode,
} from "./exerciseCoach";
import { POSE_LANDMARK_INDEX } from "./kneeAlignment";

const THAI_CHAR_REGEX = /[\u0E00-\u0E7F]/;

function runExerciseSimulation(
  exerciseId: CoachExerciseId,
  durationSec: number,
  injectError: boolean,
  targetReps = 10,
  stepMs = 100
) {
  let state = createCoachState(exerciseId, targetReps);
  let lastSpeechId = 0;
  let speechTransitions = 0;

  for (let ms = 0; ms <= durationSec * 1000; ms += stepMs) {
    const lms = generateExerciseCoachFrame(exerciseId, ms / 1000, injectError);
    state = stepCoachFrame(state, lms, ms);
    if (state.speechEventId !== lastSpeechId) {
      expect(state.speechEventId).toBe(lastSpeechId + 1);
      expect(state.lastSpeechText_en).not.toMatch(THAI_CHAR_REGEX);
      expect(state.lastSpeechText_th.length).toBeGreaterThan(0);
      lastSpeechId = state.speechEventId;
      speechTransitions += 1;
    }
  }

  return { state, speechTransitions };
}

describe("exerciseCoach state machine", () => {
  it("contains strictly English text with zero Thai characters in all EN metadata fields", () => {
    const exerciseIds = Object.keys(COACH_EXERCISES) as CoachExerciseId[];
    expect(exerciseIds).toHaveLength(4);
    for (const id of exerciseIds) {
      const spec = COACH_EXERCISES[id];
      expect(spec.name_en).not.toMatch(THAI_CHAR_REGEX);
      expect(spec.dosage_en).not.toMatch(THAI_CHAR_REGEX);
      expect(spec.precaution_en).not.toMatch(THAI_CHAR_REGEX);
      expect(spec.name_th).toMatch(THAI_CHAR_REGEX);
      expect(spec.targetReps).toBe(10);
    }
  });

  it("coaches all 4 exercises cleanly with zero warnings when injectError is false", () => {
    const cases: Array<{ id: CoachExerciseId; durationSec: number }> = [
      { id: "ex_ckc_sit_to_stand", durationSec: 13.5 },
      { id: "ex_ckc_wall_mini_squat", durationSec: 7.0 },
      { id: "ex_knee_slr", durationSec: 6.5 },
      { id: "ex_knee_heel_slide", durationSec: 7.5 },
    ];

    for (const { id, durationSec } of cases) {
      const { state, speechTransitions } = runExerciseSimulation(
        id,
        durationSec,
        false,
        10
      );
      expect(state.reps).toBeGreaterThanOrEqual(2);
      expect(state.form_score_pct).toBe(100);
      expect(state.activeWarning).toBeNull();
      expect(speechTransitions).toBe(state.reps);

      const summary = buildCoachSessionSummary(state);
      expect(summary.totalWarnings).toBe(0);
      expect(summary.summary_en).not.toMatch(THAI_CHAR_REGEX);
      expect(summary.summary_th).toMatch(THAI_CHAR_REGEX);
    }
  });

  it("triggers each exercise's primary safety warning deterministically when injectError is true", () => {
    const expectedWarnings: Array<{
      id: CoachExerciseId;
      durationSec: number;
      warning: CoachWarningCode;
    }> = [
      { id: "ex_ckc_sit_to_stand", durationSec: 6.0, warning: "valgus" },
      { id: "ex_ckc_wall_mini_squat", durationSec: 6.5, warning: "too_deep" },
      { id: "ex_knee_slr", durationSec: 6.0, warning: "extension_lag" },
      { id: "ex_knee_heel_slide", durationSec: 7.0, warning: "forced_flexion" },
    ];

    for (const { id, durationSec, warning } of expectedWarnings) {
      const { state, speechTransitions } = runExerciseSimulation(
        id,
        durationSec,
        true,
        10
      );
      expect(state.warningCounts[warning]).toBeGreaterThanOrEqual(1);
      expect(state.form_score_pct).toBeLessThan(100);
      expect(state.lastSpeechText_en).not.toMatch(THAI_CHAR_REGEX);
      expect(speechTransitions).toBeGreaterThanOrEqual(1);
      // TTS should fire only on transitions/reps, not every frame.
      expect(speechTransitions).toBeLessThan(state.totalFrames / 3);
    }

    // Also confirm fast sit-to-stand descent warning fires.
    const { state: stsFault } = runExerciseSimulation(
      "ex_ckc_sit_to_stand",
      6.0,
      true,
      10
    );
    expect(stsFault.warningCounts.too_fast_descent).toBeGreaterThanOrEqual(1);
  });

  it("triggers valgus warning on wall mini-squat when knees collapse medially", () => {
    const lms = generateExerciseCoachFrame("ex_ckc_wall_mini_squat", 1.2, false);
    lms[POSE_LANDMARK_INDEX.RIGHT_KNEE] = { x: 0.45, y: 0.62, visibility: 0.99 };
    lms[POSE_LANDMARK_INDEX.LEFT_KNEE] = { x: 0.55, y: 0.62, visibility: 0.99 };

    const state = stepCoachFrame(
      createCoachState("ex_ckc_wall_mini_squat", 5),
      lms,
      1000
    );
    expect(state.activeWarning).toBe("valgus");
    expect(state.warningCounts.valgus).toBe(1);
    expect(state.speechEventId).toBe(1);

    // Repeating the same warning frame must NOT spam speechEventId.
    const nextState = stepCoachFrame(state, lms, 1100);
    expect(nextState.speechEventId).toBe(1);
    expect(nextState.warningCounts.valgus).toBe(1);
  });

  it("marks set complete at targetReps and emits bilingual completion speech", () => {
    const { state } = runExerciseSimulation("ex_knee_slr", 7.0, false, 2);
    expect(state.reps).toBe(2);
    expect(state.isComplete).toBe(true);
    expect(state.lastSpeechText_en).toContain("Set complete");
    expect(state.lastSpeechText_en).not.toMatch(THAI_CHAR_REGEX);
    expect(state.lastSpeechText_th).toMatch(THAI_CHAR_REGEX);

    // Subsequent frames remain frozen once complete.
    const after = stepCoachFrame(
      state,
      generateExerciseCoachFrame("ex_knee_slr", 8.0, false),
      8000
    );
    expect(after).toBe(state);
  });
});
