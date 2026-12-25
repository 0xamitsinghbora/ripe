const RESEND_EMAILS_URL = "https://api.resend.com/emails";

export type McpEmailTemplate = {
  templateKey: "plan_ready" | "photo_log_hook" | "pending_logs_checkin" | "trial_ending";
  subject: string;
  text: string;
};

/** Email 1 (+0 min): Sent right after a user generates their starter plan in ChatGPT/Gemini. */
export function buildPlanReadyEmail(params: {
  calories: number;
  proteinG: number;
  openPlanUrl: string;
  trialDays: number;
}): McpEmailTemplate {
  return {
    templateKey: "plan_ready",
    subject: `Your Ripe plan is ready (${Math.round(params.calories)} kcal · ${Math.round(params.proteinG)}g protein)`,
    text: [
      `Your personalized Ripe targets are locked in: ${Math.round(params.calories)} kcal and ${Math.round(params.proteinG)}g protein per day.`,
      "",
      "Days 1-3 are ready in your assistant. Open the Ripe mobile app with the same email to unlock the full 21-day rotating plan, automatic grocery list, 3-second plate photo logging, and offline tracking:",
      params.openPlanUrl,
      "",
      `Your starter companion trial is active for ${params.trialDays} days.`,
    ].join("\n"),
  };
}

/** Email 2 (Day 2): Sells the mobile speed advantage chat cannot match. */
export function buildPhotoLogHookEmail(params: { openLogUrl: string }): McpEmailTemplate {
  return {
    templateKey: "photo_log_hook",
    subject: "Stop typing every meal — snap it in 3 seconds",
    text: [
      "Typing out ingredients in chat gets old fast.",
      "",
      "Open Ripe on your phone (same email) to snap a plate photo in 3 seconds, scan packaged barcodes with your camera, and log offline:",
      params.openLogUrl,
    ].join("\n"),
  };
}

/** Email 3 (Day 5): Loss-aversion nudge referencing saved/pending logs. */
export function buildPendingLogsCheckInEmail(params: {
  pendingCount: number;
  openPlanUrl: string;
}): McpEmailTemplate {
  const line =
    params.pendingCount > 0
      ? `You have ${params.pendingCount} logged item${params.pendingCount === 1 ? "" : "s"} waiting to sync to your phone.`
      : "Your macro targets and plan are saved and waiting for you.";
  return {
    templateKey: "pending_logs_checkin",
    subject: "Don't lose your week's momentum",
    text: [
      line,
      "",
      "Open Ripe to keep your streak, view weekly trends, and update your grocery list in one tap:",
      params.openPlanUrl,
    ].join("\n"),
  };
}

/** Email 4 (Day 6/7, non-Pro only): Web checkout or mobile sync nudge before starter trial expires. */
export function buildTrialEndingEmail(params: {
  trialDays: number;
  upgradeUrl: string;
}): McpEmailTemplate {
  return {
    templateKey: "trial_ending",
    subject: `Your ${params.trialDays}-day Ripe starter trial ends soon`,
    text: [
      `Your ${params.trialDays}-day starter companion trial is wrapping up.`,
      "",
      "Upgrade to Ripe Pro to keep full 21-day rotating plans, 1-tap meal swaps, adaptive TDEE recalibration, and unlimited logging across your assistant and phone:",
      params.upgradeUrl,
    ].join("\n"),
  };
}

/** Fire-and-forget Resend helper; never fails MCP calls and never logs email addresses. */
export async function sendMcpPlanReadyEmail(params: {
  resendApiKey?: string;
  emailFrom?: string;
  toEmail: string;
  calories: number;
  proteinG: number;
  openPlanUrl: string;
  trialDays: number;
  fetchImpl?: typeof fetch;
}): Promise<boolean> {
  if (!params.resendApiKey) return false;
  const tpl = buildPlanReadyEmail({
    calories: params.calories,
    proteinG: params.proteinG,
    openPlanUrl: params.openPlanUrl,
    trialDays: params.trialDays,
  });
  const doFetch = params.fetchImpl ?? fetch;
  const res = await doFetch(RESEND_EMAILS_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${params.resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: params.emailFrom ?? "Ripe <noreply@ripe.app>",
      to: [params.toEmail],
      subject: tpl.subject,
      text: tpl.text,
    }),
  });
  return res.ok;
}
