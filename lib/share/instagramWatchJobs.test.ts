import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  clearInstagramWatchJobsForTests,
  enqueueInstagramWatch,
  findReadyJobForUrl,
  getInstagramWatchJobs,
  getNextQueuedInstagramJob,
  getUnannouncedReadyJobs,
  labelForWatchResult,
  updateInstagramWatchJob,
} from "./instagramWatchJobs";

describe("instagramWatchJobs", () => {
  beforeEach(() => {
    clearInstagramWatchJobsForTests();
  });

  it("canonicalizes, deduplicates active jobs, and exposes next queued job", () => {
    const a = enqueueInstagramWatch({ url: "https://www.instagram.com/reel/ABC123/?igsh=one" });
    const b = enqueueInstagramWatch({ url: "https://www.instagram.com/reels/ABC123/?igsh=two" });
    assert.ok(a && b);
    assert.equal(a.id, b.id);
    assert.equal(getInstagramWatchJobs().length, 1);
    assert.equal(getNextQueuedInstagramJob()?.id, a.id);
  });

  it("tracks ready & unannounced results for foreground toast recovery", () => {
    const job = enqueueInstagramWatch({ url: "https://www.instagram.com/p/CORN99/" });
    assert.ok(job);
    const result = {
      status: "ok" as const,
      kind: "recipe" as const,
      platform: "instagram" as const,
      canonicalUrl: "https://www.instagram.com/p/CORN99/",
      canonicalId: "CORN99",
      sourceBasis: "instagram_video" as const,
      cacheHit: false,
      generatedByModel: true,
      recipe: {
        id: "imp_1",
        name: "Air Fryer Crispy Corn",
        prepMinutes: 5,
        cookMinutes: 15,
        ingredients: [],
        steps: ["Air fry."],
        tips: [],
        source: "imported" as const,
        averageRating: 0,
        ratingCount: 0,
      },
    };
    updateInstagramWatchJob(job.id, { status: "ready", result, announced: false });
    assert.equal(findReadyJobForUrl("https://www.instagram.com/p/CORN99/?igsh=x")?.id, job.id);
    assert.equal(getUnannouncedReadyJobs().length, 1);
    assert.equal(labelForWatchResult(result), "Air Fryer Crispy Corn");

    updateInstagramWatchJob(job.id, { announced: true });
    assert.equal(getUnannouncedReadyJobs().length, 0);
  });

  it("rejects non-Instagram URLs", () => {
    assert.equal(enqueueInstagramWatch({ url: "https://example.com/recipe" }), null);
  });
});
