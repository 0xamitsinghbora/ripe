import { useCallback, useState } from "react";
import { ApiRequestError } from "@/lib/api/errors";
import { openAuthSheet } from "@/lib/auth/authModalBus";
import { isAuthRequiredError } from "@/lib/auth/authHelpers";
import logError from "@/lib/utils/logError";
import type { FamilyResponse } from "@/shared/api";
import { pushFamilyUpdates, saveFamily } from "./familySync";

export const FAMILY_SIGN_IN_REASON = "Sign in to link your family.";
const OFFLINE_MESSAGE = "Couldn't reach Ripe. Check your connection and try again.";

export type FamilyActionResult = { ok: true } | { ok: false; message?: string };

/**
 * Runs one family request and keeps the stored family in step with the
 * server's answer. `pending` names the action that is running, so its button
 * can show progress. A sign-in error opens the sign-in sheet and returns no
 * message; any other error returns the message to show.
 */
export function useFamilyAction() {
  const [pending, setPending] = useState<string | null>(null);

  const run = useCallback(async (key: string, request: () => Promise<FamilyResponse>): Promise<FamilyActionResult> => {
    setPending(key);
    try {
      const { family } = await request();
      saveFamily(family);
      if (family) {
        pushFamilyUpdates(Date.now(), true).catch((error: unknown) => {
          logError("familyAction push", error);
        });
      }
      return { ok: true };
    } catch (error) {
      if (isAuthRequiredError(error)) {
        openAuthSheet({ reason: FAMILY_SIGN_IN_REASON });
        return { ok: false };
      }
      if (error instanceof ApiRequestError && !error.isTransient) return { ok: false, message: error.message };
      logError("familyAction", error);
      return { ok: false, message: OFFLINE_MESSAGE };
    } finally {
      setPending(null);
    }
  }, []);

  return { pending, run };
}
