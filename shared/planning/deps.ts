/**
 * What a plan engine needs from the outside world. Production passes
 * randomUUID and Date.now; tests pass counters. A plan's content never
 * depends on these, only its ids and timestamp.
 */
export type EngineDeps = {
  newId: () => string;
  now: () => number;
};
