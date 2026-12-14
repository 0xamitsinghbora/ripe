import { createContext, useCallback, useContext, useEffect, useRef } from "react";

/** How long the picked option stays highlighted before the next step slides in. */
export const ADVANCE_DELAY_MS = 250;

/** Outside a flow there is nothing to move on to. */
function stayPut() {
  return undefined;
}

const AdvanceContext = createContext<() => void>(stayPut);

/** Lets a step move the flow on, as pressing Next would. */
export const OnboardingAdvanceProvider = AdvanceContext.Provider;

/**
 * For single-choice steps: call the returned function after saving the pick.
 * The option shows as selected for a moment, then the flow moves on. Leaving
 * the step first (Back) cancels it.
 */
export function useAdvanceAfterPick() {
  const advance = useContext(AdvanceContext);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      advance();
    }, ADVANCE_DELAY_MS);
  }, [advance]);
}
