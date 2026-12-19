import { createContext } from "react";

/** The ink of the tinted `Surface` around a `Text`, or null outside one. */
export const TintInkContext = createContext<string | null>(null);
