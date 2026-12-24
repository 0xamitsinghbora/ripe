import assert from "node:assert/strict";
import { test } from "node:test";
import {
  appendReactionEntry,
  clearPendingDeleteIds,
  enqueuePendingDeleteIds,
  localTimelineUriMap,
  offlineCheckInsFromLocalTimeline,
  removeLocalTimelineEntry,
  SKIN_MAX_LOCAL_TIMELINE,
  SKIN_MAX_PENDING_DELETES,
  SKIN_MAX_REACTIONS,
  upsertLocalTimelineEntry,
  type SkinLocalTimelineEntry,
  type SkinReactionEntry,
} from "./skinTimeline";

void test("upsertLocalTimelineEntry deduplicates, keeps newest first, and caps at 50", () => {
  let list: SkinLocalTimelineEntry[] = [];
  for (let i = 0; i < SKIN_MAX_LOCAL_TIMELINE + 5; i++) {
    list = upsertLocalTimelineEntry(list, {
      checkInId: `c-${i}`,
      localUri: `file:///tmp/c-${i}.jpg`,
      zone: "full_face",
      createdAt: `2026-12-${String((i % 28) + 1).padStart(2, "0")}T10:00:00Z`,
    });
  }
  assert.equal(list.length, SKIN_MAX_LOCAL_TIMELINE);
  assert.equal(list[0].checkInId, `c-${SKIN_MAX_LOCAL_TIMELINE + 4}`);

  // Updating an existing entry moves it to front without creating a duplicate.
  const updated = upsertLocalTimelineEntry(list, {
    checkInId: "c-20",
    localUri: "file:///tmp/c-20-updated.jpg",
    zone: "cheeks",
    createdAt: "2026-12-25T10:00:00Z",
  });
  assert.equal(updated.length, SKIN_MAX_LOCAL_TIMELINE);
  assert.equal(updated[0].checkInId, "c-20");
  assert.equal(updated[0].localUri, "file:///tmp/c-20-updated.jpg");
  assert.equal(localTimelineUriMap(updated)["c-20"], "file:///tmp/c-20-updated.jpg");
});

void test("removeLocalTimelineEntry prunes deleted check-in cleanly", () => {
  const initial: SkinLocalTimelineEntry[] = [
    { checkInId: "a", localUri: "file:///a.jpg", zone: "full_face", createdAt: "2026-12-24T10:00:00Z" },
    { checkInId: "b", localUri: "file:///b.jpg", zone: "chin", createdAt: "2026-12-25T10:00:00Z" },
  ];
  const next = removeLocalTimelineEntry(initial, "a");
  assert.equal(next.length, 1);
  assert.equal(next[0].checkInId, "b");
  assert.equal(localTimelineUriMap(next).a, undefined);
});

void test("appendReactionEntry prepends and caps at 50 reactions", () => {
  let list: SkinReactionEntry[] = [];
  for (let i = 0; i < SKIN_MAX_REACTIONS + 4; i++) {
    list = appendReactionEntry(list, {
      id: `rx-${i}`,
      dateKey: "2026-12-25",
      kind: "stinging",
      pausedActive: "salicylic_acid",
      note: `note ${i}`,
      createdAt: "2026-12-25T10:00:00Z",
    });
  }
  assert.equal(list.length, SKIN_MAX_REACTIONS);
  assert.equal(list[0].id, `rx-${SKIN_MAX_REACTIONS + 3}`);
  assert.equal(list[0].note, `note ${SKIN_MAX_REACTIONS + 3}`);
});

void test("offlineCheckInsFromLocalTimeline preserves cached summary and observations", () => {
  const rows = offlineCheckInsFromLocalTimeline([
    {
      checkInId: "c-1",
      localUri: "file:///c-1.jpg",
      zone: "cheeks",
      createdAt: "2026-12-25T10:00:00Z",
      summary: "Mild shine on cheeks.",
      observations: {
        oiliness: "mild",
        dryness: "none",
        visibleBreakouts: "none",
        redness: "mild",
        unevenTone: "none",
      },
    },
    {
      checkInId: "c-2",
      localUri: "file:///c-2.jpg",
      zone: "full_face",
      createdAt: "2026-12-24T10:00:00Z",
    },
  ]);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].progressPhotoId, null);
  assert.equal(rows[0].summary, "Mild shine on cheeks.");
  assert.equal(rows[0].observations.oiliness, "mild");
  assert.equal(rows[1].summary, "Saved on this device.");
  assert.equal(rows[1].observations.oiliness, "none");
});

void test("enqueuePendingDeleteIds deduplicates, caps at 50, and clears resolved IDs", () => {
  const queued = enqueuePendingDeleteIds(["b", "c"], ["a", "b"]);
  assert.deepEqual(queued, ["a", "b", "c"]);
  assert.deepEqual(clearPendingDeleteIds(queued, ["b", "missing"]), ["a", "c"]);

  const many = Array.from({ length: SKIN_MAX_PENDING_DELETES + 10 }, (_, i) => `id-${i}`);
  const capped = enqueuePendingDeleteIds([], many);
  assert.equal(capped.length, SKIN_MAX_PENDING_DELETES);
  assert.equal(capped[0], "id-0");
});
