import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NormalizedLandmark } from "../biomechanics/kneeAlignment";
import {
  MAX_VISIT_HISTORY,
  VISIT_HISTORY_STORAGE_KEY,
  clearVisitHistory,
  deleteVisitSnapshot,
  loadVisitHistory,
  saveVisitSnapshot,
  type SaveVisitSnapshotInput,
} from "./visitHistory";

function makeSampleLandmarks(): NormalizedLandmark[] {
  return Array.from({ length: 33 }, (_, idx) => ({
    x: idx * 0.01,
    y: 0.2 + idx * 0.01,
    z: 0,
    visibility: 0.95,
  }));
}

function makeSnapshotInput(
  overrides: Partial<SaveVisitSnapshotInput> = {}
): SaveVisitSnapshotInput {
  return {
    label: "Visit 1",
    viewPlane: "anterior",
    patientSex: "female",
    aspectRatio: 0.75,
    primaryDeformity: "varus",
    primarySeverity: "mild",
    coronalRightDeg: 4.2,
    coronalLeftDeg: 3.8,
    qAngleRightDeg: 16.1,
    qAngleLeftDeg: 15.7,
    pelvicTiltDeg: 1.1,
    sagittalExtDeg: 1.0,
    landmarks: makeSampleLandmarks(),
    ...overrides,
  };
}

describe("visitHistory", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns an empty array when nothing is stored", () => {
    expect(loadVisitHistory()).toEqual([]);
  });

  it("saves snapshots newest first under bodypose-visits-v1 with optional ROM fields", () => {
    const first = saveVisitSnapshot(
      makeSnapshotInput({
        id: "v1",
        savedAt: "2026-12-20T09:00:00.000Z",
        label: "Baseline",
      })
    );
    expect(first).toHaveLength(1);

    const second = saveVisitSnapshot(
      makeSnapshotInput({
        id: "v2",
        savedAt: "2026-12-25T09:00:00.000Z",
        label: "Follow-up",
        aromFlexDeg: 112.5,
        promFlexDeg: 118.0,
      })
    );
    expect(second.map((v) => v.id)).toEqual(["v2", "v1"]);
    expect(second[0].aromFlexDeg).toBe(112.5);
    expect(second[0].promFlexDeg).toBe(118.0);
    expect(second[1].aromFlexDeg).toBeUndefined();

    const raw = window.localStorage.getItem(VISIT_HISTORY_STORAGE_KEY);
    expect(raw).not.toBeNull();
    expect(loadVisitHistory().map((v) => v.id)).toEqual(["v2", "v1"]);
  });

  it("caps stored history at 10 newest visits", () => {
    for (let i = 1; i <= MAX_VISIT_HISTORY + 3; i += 1) {
      saveVisitSnapshot(
        makeSnapshotInput({
          id: `v${i}`,
          savedAt: `2026-12-${String(i).padStart(2, "0")}T09:00:00.000Z`,
          label: `Visit ${i}`,
        })
      );
    }

    const loaded = loadVisitHistory();
    expect(loaded).toHaveLength(MAX_VISIT_HISTORY);
    expect(loaded[0].id).toBe("v13");
    expect(loaded[loaded.length - 1].id).toBe("v4");
  });

  it("strips extra photo/blob properties from saved snapshots and landmarks for PDPA safety", () => {
    const dirtyInput = {
      ...makeSnapshotInput({ id: "pdpa-1" }),
      photoDataUrl: "data:image/png;base64,SECRET",
      imageBlob: "blob:https://example.com/secret",
      landmarks: [
        {
          x: 0.5,
          y: 0.5,
          z: 0.1,
          visibility: 0.9,
          extraCrop: "data:image/jpeg;base64,NOPE",
        } as NormalizedLandmark,
      ],
    } as SaveVisitSnapshotInput;

    saveVisitSnapshot(dirtyInput);
    const raw = window.localStorage.getItem(VISIT_HISTORY_STORAGE_KEY) ?? "";
    expect(raw).not.toContain("photoDataUrl");
    expect(raw).not.toContain("imageBlob");
    expect(raw).not.toContain("extraCrop");
    expect(raw).not.toContain("SECRET");
    expect(loadVisitHistory()[0].landmarks[0]).toEqual({
      x: 0.5,
      y: 0.5,
      z: 0.1,
      visibility: 0.9,
    });
  });

  it("replaces existing entry when saving with the same id", () => {
    saveVisitSnapshot(makeSnapshotInput({ id: "dup", label: "Old" }));
    saveVisitSnapshot(makeSnapshotInput({ id: "other", label: "Other" }));
    const updated = saveVisitSnapshot(
      makeSnapshotInput({ id: "dup", label: "Updated" })
    );
    expect(updated.map((v) => v.id)).toEqual(["dup", "other"]);
    expect(updated[0].label).toBe("Updated");
  });

  it("deletes a single snapshot and clears all snapshots", () => {
    saveVisitSnapshot(makeSnapshotInput({ id: "a", label: "A" }));
    saveVisitSnapshot(makeSnapshotInput({ id: "b", label: "B" }));

    const afterDelete = deleteVisitSnapshot("b");
    expect(afterDelete.map((v) => v.id)).toEqual(["a"]);
    expect(loadVisitHistory().map((v) => v.id)).toEqual(["a"]);

    clearVisitHistory();
    expect(loadVisitHistory()).toEqual([]);
    expect(window.localStorage.getItem(VISIT_HISTORY_STORAGE_KEY)).toBeNull();
  });

  it("handles corrupted JSON and invalid entries gracefully", () => {
    window.localStorage.setItem(VISIT_HISTORY_STORAGE_KEY, "{not valid json");
    expect(loadVisitHistory()).toEqual([]);

    window.localStorage.setItem(
      VISIT_HISTORY_STORAGE_KEY,
      JSON.stringify({ not: "an array" })
    );
    expect(loadVisitHistory()).toEqual([]);

    window.localStorage.setItem(
      VISIT_HISTORY_STORAGE_KEY,
      JSON.stringify([
        { id: "bad-entry" },
        {
          ...makeSnapshotInput({ id: "good-entry" }),
          savedAt: "2026-12-25T10:00:00.000Z",
        },
      ])
    );
    expect(loadVisitHistory().map((v) => v.id)).toEqual(["good-entry"]);
  });

  it("falls back safely when localStorage throws", () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Access denied", "SecurityError");
    });

    expect(loadVisitHistory()).toEqual([]);
    expect(() =>
      saveVisitSnapshot(makeSnapshotInput({ id: "safe-fail" }))
    ).not.toThrow();
    expect(deleteVisitSnapshot("safe-fail")).toEqual([]);
    expect(() => clearVisitHistory()).not.toThrow();
  });
});
