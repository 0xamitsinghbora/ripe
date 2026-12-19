import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

/** How long the picked option stays highlighted before the next step slides in. */
export const ADVANCE_DELAY_MS = 250;

/** Outside a flow there is nothing to move on to. */
function stayPut() {
  return undefined;
}

const AdvanceContext = createContext<() => void>(stayPut);

/** Lets a step move the flow on, as pressing Continue would. */
export const OnboardingAdvanceProvider = AdvanceContext.Provider;

const StepBackContext = createContext<() => void>(stayPut);

/** Lets a step send the flow back one, as the back arrow would. */
export const OnboardingStepBackProvider = StepBackContext.Provider;

/** Goes back one step ("Adjust the pace" on the plan). */
export function useStepBack() {
  return useContext(StepBackContext);
}

/**
 * Moves on at once: for buttons, where there is no pick to show first. It goes
 * after the next render, so an answer saved in the same press counts; before
 * that the step still looks unanswered and would refuse to move.
 */
export function useAdvance() {
  const advance = useContext(AdvanceContext);
  const [asked, setAsked] = useState(0);
  useEffect(() => {
    if (asked > 0) advance();
  }, [asked, advance]);
  return useCallback(() => {
    setAsked((n) => n + 1);
  }, []);
}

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
