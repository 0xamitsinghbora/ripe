/**
 * Background Instagram Reel/Post watcher queue.
 *
 * Lets users share a Reel to Ripe and immediately keep using Instagram or Ripe
 * without staring at a loading spinner. `InstagramWatchHost` (mounted once in
 * `app/app/_layout.tsx`) drains queued jobs, notifies when ready (toast with
 * 1-tap Open when active, local OS notification when backgrounded), and keeps
 * recent results so nothing is lost if a toast is dismissed.
 */

import type { InstagramWatchResult } from "@/shared/api";
import { instagramEmbedUrl } from "@/shared/share/instagramEmbed";

export type InstagramDirectMedia = {
  kind: "video" | "images";
  videoUrl?: string;
  imageUrls: string[];
  caption?: string;
};

export type InstagramWatchJobStatus = "queued" | "watching" | "ready" | "failed";

export type InstagramWatchJob = {
  id: string;
  canonicalUrl: string;
  canonicalId: string;
  caption?: string;
  /** Optional pre-resolved Meta CDN media from an initial `/lookup` so the host skips a duplicate call. */
  directMedia?: InstagramDirectMedia;
  status: InstagramWatchJobStatus;
  result?: Extract<InstagramWatchResult, { status: "ok" }>;
  error?: string;
  canRetry?: boolean;
  /** True once the user has been notified in-app via toast or tapped Open. */
  announced: boolean;
  createdAt: number;
  updatedAt: number;
};

const MAX_JOBS = 10;

let jobs: InstagramWatchJob[] = [];
const listeners = new Set<() => void>();

function emit(): void {
  for (const listener of listeners) listener();
}

export function subscribeInstagramWatchJobs(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getInstagramWatchJobs(): readonly InstagramWatchJob[] {
  return jobs;
}

export function findReadyJobForUrl(rawUrl: string): InstagramWatchJob | undefined {
  const target = instagramEmbedUrl(rawUrl);
  if (!target) return undefined;
  return jobs.find((j) => j.canonicalUrl === target.canonicalUrl && j.status === "ready" && j.result);
}

export function enqueueInstagramWatch(input: {
  url: string;
  caption?: string;
  directMedia?: InstagramDirectMedia;
}): InstagramWatchJob | null {
  const target = instagramEmbedUrl(input.url);
  if (!target) return null;
  const now = Date.now();
  const existing = jobs.find((j) => j.canonicalUrl === target.canonicalUrl);
  if (existing && (existing.status === "queued" || existing.status === "watching")) {
    return existing;
  }
  const job: InstagramWatchJob = {
    id: `igj_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    canonicalUrl: target.canonicalUrl,
    canonicalId: target.canonicalId,
    ...(input.caption ? { caption: input.caption } : {}),
    ...(input.directMedia ? { directMedia: input.directMedia } : {}),
    status: "queued",
    announced: false,
    createdAt: now,
    updatedAt: now,
  };
  jobs = [job, ...jobs.filter((j) => j.canonicalUrl !== target.canonicalUrl)].slice(0, MAX_JOBS);
  emit();
  return job;
}

export function updateInstagramWatchJob(
  id: string,
  patch: Partial<Omit<InstagramWatchJob, "id" | "canonicalUrl" | "canonicalId" | "createdAt">>,
): void {
  const idx = jobs.findIndex((job) => job.id === id);
  if (idx === -1) return;
  jobs = jobs.map((job, i) => (i === idx ? { ...job, ...patch, updatedAt: Date.now() } : job));
  emit();
}

export function getNextQueuedInstagramJob(): InstagramWatchJob | undefined {
  return jobs.find((j) => j.status === "queued");
}

export function getUnannouncedReadyJobs(): InstagramWatchJob[] {
  return jobs.filter((j) => j.status === "ready" && !j.announced && j.result);
}

export function labelForWatchResult(result: Extract<InstagramWatchResult, { status: "ok" }>): string {
  if (result.kind === "recipe") return result.recipe.name;
  return result.workout.title;
}

export function clearInstagramWatchJobsForTests(): void {
  jobs = [];
  listeners.clear();
}
