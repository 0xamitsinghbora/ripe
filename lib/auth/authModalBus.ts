import { useEffect, useState } from "react";
import type { SignInResult } from "./authClient";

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
