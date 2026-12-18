import { useEffect, useState } from "react";
import type { SignInResult } from "./authClient";
import { isAuthRequiredError } from "./authHelpers";

export type AuthSheetRequest = {
  open: boolean;
  reason?: string;
  onSignedIn?: (result: SignInResult) => void;
};

type Listener = (req: AuthSheetRequest) => void;

const listeners = new Set<Listener>();
let currentRequest: AuthSheetRequest = { open: false };

function emit(next: AuthSheetRequest): void {
  currentRequest = next;
  for (const listener of listeners) {
    listener(next);
  }
}

export function openAuthSheet(
  options: { reason?: string; onSignedIn?: (result: SignInResult) => void } = {},
): void {
  emit({
    open: true,
    reason: options.reason,
    onSignedIn: options.onSignedIn,
  });
}

export function closeAuthSheet(): void {
  emit({ open: false });
}

export function handleAuthRequiredError(
  error: unknown,
  reason: string,
  onSignedIn?: (result: SignInResult) => void,
): boolean {
  if (!isAuthRequiredError(error)) return false;
  openAuthSheet({ reason, onSignedIn });
  return true;
}

export function useAuthSheetRequest(): AuthSheetRequest {
  const [req, setReq] = useState<AuthSheetRequest>(currentRequest);

  useEffect(() => {
    setReq(currentRequest);
    listeners.add(setReq);
    return () => {
      listeners.delete(setReq);
    };
  }, []);

  return req;
}
