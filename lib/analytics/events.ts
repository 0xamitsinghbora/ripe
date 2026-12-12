import { isGuestAccount, type AccountInfo, type EmailVerifyResponse } from "@/shared/api";
import { posthog } from "./client";
import { captureCrashException, setCrashUser } from "../monitoring/sentry";

/**
 * Every product event the app sends, with its properties. Keep names
 * `object_verb` in snake_case and add new events here, so the PostHog
 * event list stays clean and dashboards don't break on a typo.
 *
 * Never put free text, emails, photo URIs or health details (weight, body
 * measurements, pregnancy) in properties: only ids, enums and counts.
 */
export type AnalyticsEvents = {
  onboarding_step_viewed: { step: string; index: number; total: number };
  onboarding_completed: { goal: string; dietary_preference: string; training_focus: string };

  meal_analysis_started: { method: MealMethod };
  meal_analysis_succeeded: { method: MealMethod; item_count: number; duration_ms: number };
  meal_analysis_failed: { method: MealMethod; duration_ms: number };
  meal_logged: {
    method: "manual" | "quick_add" | "recipe" | "favourite" | "frequent" | "search" | "copy" | "diet_plan" | "barcode_scanner";
    item_count: number;
  };
  meal_corrected: { kind: "text" | "alternative" };
  store_review_requested: { trigger: "streak_7" | "goal_reached" };
  recipe_saved: Record<string, never>;
  food_favourited: Record<string, never>;

  feedback_sent: { category: "bug" | "idea" | "other" };

  weekly_report_viewed: { weeks_ago: number };
  notification_opened: { kind: string };
  notifications_permission: { granted: boolean };
  health_connect_connected: { granted_count: number };
  health_connect_disconnected: Record<string, never>;

  meal_plan_generation_started: Record<string, never>;
  meal_plan_generated: { duration_ms: number; meal_count: number };
  meal_plan_generation_failed: { duration_ms: number };

  workout_completed: {
    duration_s: number;
    exercise_count: number;
    set_count: number;
    pr_count: number;
    from_routine: boolean;
  };

  sign_in_code_requested: Record<string, never>;
  signed_in: { mode: EmailVerifyResponse["mode"]; method: "email" | "apple" | "google" };
  sign_in_failed: { method: "apple" | "google"; code: string };
  signed_out: Record<string, never>;
  account_deleted: Record<string, never>;

  paywall_viewed: { source: PaywallSource };
  purchase_started: { source: PaywallSource; package: string; has_trial: boolean };
  purchase_completed: { source: PaywallSource; package: string; has_trial: boolean };
  purchase_cancelled: { source: PaywallSource; package: string };
  purchase_failed: { source: PaywallSource; package: string };
  purchases_restored: { is_pro: boolean };
};

/** Where the paywall was opened from. */
export type PaywallSource = "onboarding" | "photo_limit" | "profile";

export type MealMethod = "photo" | "barcode" | "description" | "label";

type EventsWithoutProps = {
  [K in keyof AnalyticsEvents]: AnalyticsEvents[K] extends Record<string, never> ? K : never;
}[keyof AnalyticsEvents];

export function track(event: EventsWithoutProps): void;
export function track<K extends keyof AnalyticsEvents>(event: K, properties: AnalyticsEvents[K]): void;
export function track(event: keyof AnalyticsEvents, properties?: Record<string, string | number | boolean>): void {
  posthog.capture(event, properties);
}

/**
 * Ties this device's events and replays to the account. Only the opaque
 * account id is sent; the email stays out of PostHog.
 */
export function identifyAccount(account: AccountInfo): void {
  setCrashUser(account.id);
  // The SDK loads its stored identity asynchronously; compare after that.
  void posthog.ready().then(() => {
    const current = posthog.getDistinctId();
    if (current === account.id) return;
    // Already identified as another account (a revoked session replaced by a
    // new guest, or a restore onto this phone): don't merge the two people.
    if (current !== posthog.getAnonymousId()) posthog.reset();
    posthog.identify(account.id, {
      $set: { is_guest: isGuestAccount(account), auth_providers: account.providers ?? [] },
      $set_once: { account_created_at: new Date(account.createdAt).toISOString() },
    });
  });
}

/** Starts a fresh anonymous identity, after sign-out or account deletion. */
export function resetIdentity(): void {
  setCrashUser(null);
  void posthog.ready().then(() => {
    posthog.reset();
  });
}

/** Reports a caught error that the user saw or that broke a flow. */
export function reportError(error: unknown, context: string): void {
  posthog.captureException(error, { context });
  captureCrashException(error, context);
}
