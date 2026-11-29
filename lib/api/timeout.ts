/**
 * An abort signal that fires after `ms`. `AbortSignal.timeout` is not
 * available on every Hermes version, so this builds one from a controller.
 */
export function timeoutSignal(ms: number): { signal: AbortSignal; timedOut: () => boolean; clear: () => void } {
  const controller = new AbortController();
  let fired = false;
  const timer = setTimeout(() => {
    fired = true;
    controller.abort();
  }, ms);
  return { signal: controller.signal, timedOut: () => fired, clear: () => { clearTimeout(timer); } };
}
