import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compareCaption,
  comparePair,
  isPhotoPose,
  mergeRemoteProgressPhotos,
  photoDue,
  photosOfGroup,
  photosOfPose,
  weightForPhoto,
  type ProgressPhoto,
} from "./progressPhotos";

const DAY = 86_400_000;
const photo = (id: string, day: number, pose: ProgressPhoto["pose"] = "front", weightKg?: number): ProgressPhoto => ({
  id,
  takenAt: day * DAY,
  pose,
  uri: `file:///${id}.jpg`,
  weightKg,
});

describe("progress photos", () => {
  const photos = [photo("c", 30), photo("a", 0), photo("s", 5, "side"), photo("b", 14)];

  it("sorts a pose oldest first", () => {
    assert.deepEqual(photosOfPose(photos, "front").map((p) => p.id), ["a", "b", "c"]);
  });

  it("compares first and latest by default, or the picked ones in time order", () => {
    assert.deepEqual(Object.values(comparePair(photos, "front") ?? {}).map((p) => p.id), ["a", "c"]);
    const picked = comparePair(photos, "front", { beforeId: "c", afterId: "b" });
    assert.deepEqual([picked?.before.id, picked?.after.id], ["b", "c"]);
    assert.equal(comparePair(photos, "side"), null);
    assert.equal(comparePair(photos, "front", { beforeId: "b", afterId: "b" }), null);
  });

  it("captions the gap and the weight change", () => {
    assert.equal(compareCaption(photo("a", 0, "front", 80), photo("b", 42, "front", 76.8), "kg"), "6 weeks apart · −3.2 kg");
    assert.equal(compareCaption(photo("a", 0, "front", 80), photo("b", 42, "front", 76.8), "lbs"), "6 weeks apart · −7.1 lbs");
    assert.equal(compareCaption(photo("a", 0), photo("b", 3), "kg"), "3 days apart");
    assert.equal(compareCaption(photo("a", 0), photo("b", 0), "kg"), "Same day");
    assert.equal(compareCaption(photo("a", 0, "front", 70), photo("b", 1, "front", 70), "kg"), "1 day apart · same weight");
  });

  it("suggests a photo when none exist or every 2 weeks", () => {
    assert.equal(photoDue([], 0), true);
    assert.equal(photoDue(photos, 43 * DAY), false);
    assert.equal(photoDue(photos, 44 * DAY), true);
  });

  it("supports face photos and groups body vs face photos", () => {
    const withFace = [...photos, photo("f1", 2, "face"), photo("f2", 20, "face")];
    assert.deepEqual(
      photosOfPose(withFace, "face").map((p) => p.id),
      ["f1", "f2"],
    );
    assert.deepEqual(
      photosOfGroup(withFace, "face").map((p) => p.id),
      ["f1", "f2"],
    );
    assert.deepEqual(
      photosOfGroup(withFace, "body").map((p) => p.id),
      ["c", "a", "s", "b"],
    );
    assert.equal(isPhotoPose("face"), true);
    assert.equal(isPhotoPose("front"), true);
    assert.equal(isPhotoPose("other"), false);
    assert.equal(isPhotoPose(undefined), false);
  });
});

describe("weightForPhoto", () => {
  const DAY = 86_400_000;
  const now = 100 * DAY;

  it("uses the latest recent weigh-in", () => {
    assert.equal(weightForPhoto([{ at: now - 2 * DAY, kg: 78 }, { at: now - DAY, kg: 77.4 }], now), 77.4);
  });

  it("ignores weigh-ins older than 3 days, or none at all", () => {
    assert.equal(weightForPhoto([{ at: now - 4 * DAY, kg: 78 }], now), undefined);
    assert.equal(weightForPhoto([], now), undefined);
  });

  it("merges remote body progress photos without duplicating local entries", () => {
    const local: ProgressPhoto[] = [
      { id: "local-1", takenAt: 10 * DAY, pose: "side", uri: "file:///local-1.jpg", remoteId: "r-1" },
    ];
    const merged = mergeRemoteProgressPhotos(local, [
      { id: "r-1", kind: "body", createdAt: new Date(10 * DAY).toISOString() },
      { id: "r-2", kind: "body", createdAt: new Date(5 * DAY).toISOString() },
      { id: "r-3", kind: "skin", createdAt: new Date(20 * DAY).toISOString() },
    ]);
    assert.equal(merged.length, 3);
    assert.deepEqual(
      merged.map((p) => p.remoteId),
      ["r-2", "r-1", "r-3"],
    );
    assert.equal(merged[0].uri, "");
    assert.equal(merged[0].pose, "front");
    assert.equal(merged[1].pose, "side");
    assert.equal(merged[2].pose, "face");
  });

  it("ignores weigh-ins after the photo", () => {
    assert.equal(weightForPhoto([{ at: now + DAY, kg: 76 }], now), undefined);
  });
});
