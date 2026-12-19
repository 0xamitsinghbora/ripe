import { useState } from "react";
import { trackEvent } from "@/lib/analytics";
import { askCoach } from "@/lib/api/client";
import { ApiRequestError } from "@/lib/api/errors";
import { isAuthRequiredError } from "@/lib/auth/authHelpers";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { useProfile } from "@/lib/db/hooks";
import { useNotificationSettings } from "@/lib/notifications/notifications";
import {
  getPaywallGateReason,
  recordLocalAiScan,
  refreshEntitlementFromServer,
} from "@/lib/pricing/entitlementStore";
import { storage, useStoredJson } from "@/lib/storage/mmkv";
import type { CoachMessage } from "@/shared/api";
import { coachPersona } from "./persona";
import useCoachContext from "./useCoachContext";

const THREAD_KEY = "coach.thread";
const NO_TURNS: CoachTurn[] = [];
/** Kept on the phone; older turns drop off. */
const KEEP = 60;
/** Sent with each question, so the coach follows the conversation. */
const HISTORY = 8;

/** `followUps` only on coach turns: next questions to offer as chips. */
type CoachTurn = CoachMessage & { at: number; followUps?: string[] };

/**
 * The conversation with the coach, kept on the phone, and `ask` to send a
 * question with the current context (profile, plan, today's logs).
 */
export default function useCoachChat() {
  const profile = useProfile();
  const settings = useNotificationSettings();
  const context = useCoachContext();
  const [thread, setThread] = useStoredJson<CoachTurn[]>(THREAD_KEY, NO_TURNS);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [upgradeRequired, setUpgradeRequired] = useState(false);
  /** The thread as it was before `clear`, until the Undo is used or dismissed. */
  const [cleared, setCleared] = useState<CoachTurn[] | null>(null);

  const save = (turns: CoachTurn[]) => {
    setThread(turns.slice(-KEEP));
  };

  /** `before`: the conversation the question follows. */
  const ask = async (question: string, before: CoachTurn[] = thread) => {
    const text = question.trim();
    if (!text || pending) return;
    const persona = coachPersona(profile.data, { tone: settings.nudgeTone });
    const asked: CoachTurn[] = [...before, { role: "user", text, at: Date.now() }];
    save(asked);
    setError(null);
    setUpgradeRequired(false);
    setPending(true);
    try {
      const reply = await askCoach({
        question: text,
        history: before.slice(-HISTORY).map(({ role, text: turn }) => ({ role, text: turn.slice(0, 2000) })),
        persona: {
          name: persona.name,
          title: persona.title,
          gender: persona.gender,
          role: persona.role,
          region: persona.region,
          tone: persona.tone,
          ...(persona.specialty ? { specialty: persona.specialty } : {}),
        },
        context,
      });
      recordLocalAiScan();
      void refreshEntitlementFromServer().catch(() => undefined);
      save([
        ...asked,
        {
          role: "coach",
          text: reply.answer,
          at: Date.now(),
          ...(reply.followUps?.length ? { followUps: reply.followUps } : {}),
        },
      ]);
      trackEvent("coach_asked", { status: "answered" });
    } catch (e) {
      const code = e instanceof ApiRequestError ? e.code : undefined;
      if (isAuthRequiredError(e)) {
        trackEvent("coach_asked", { status: "auth_required", error_code: code });
        openAuthSheet({ reason: "Sign in to ask your AI coach." });
        setError("Sign in to ask your coach.");
      } else {
        const gate = getPaywallGateReason(e);
        if (gate) {
          trackEvent("coach_asked", { status: "quota_gated", error_code: code });
          setUpgradeRequired(true);
          setError(
            e instanceof ApiRequestError && e.message
              ? e.message
              : "You've reached your free AI limit. Upgrade to Ripe Pro to keep chatting.",
          );
        } else {
          trackEvent("coach_asked", { status: "error", error_code: code ?? "unknown" });
          setError(
            code === "offline" || code === "timeout"
              ? "You're offline. Ask again when you're connected."
              : code === "rate_limited"
                ? "That's a lot of questions for now. Try again in a while."
                : "Couldn't get an answer. Try again."
          );
        }
      }
    } finally {
      setPending(false);
    }
  };

  /** Asks the last question again after a failure. */
  const retry = () => {
    const last = thread.at(-1);
    if (last?.role !== "user") return;
    void ask(last.text, thread.slice(0, -1));
  };

  /** Clears the chat at once; `undoClear` brings it back (show it in a toast). */
  const clear = () => {
    setCleared(thread.length > 0 ? thread : null);
    storage.delete(THREAD_KEY);
    setError(null);
    setUpgradeRequired(false);
  };

  const undoClear = () => {
    if (cleared) save(cleared);
    setCleared(null);
  };

  /** Chips under the last answer; none once the user has asked again. */
  const last = thread.at(-1);
  const followUps = !pending && last?.role === "coach" ? (last.followUps ?? []) : [];

  return { thread, pending, error, upgradeRequired, ask, retry, clear, undoClear, canUndoClear: cleared !== null, followUps };
}
