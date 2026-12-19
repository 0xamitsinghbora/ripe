export type CaptureRequest = "type" | "say";

type Listener = (request: CaptureRequest) => void;

const listeners = new Set<Listener>();

/** Asks the capture bar to open its keyboard ("type") or start listening ("say"), from any screen over it. */
export function requestCapture(request: CaptureRequest): void {
  for (const listener of listeners) listener(request);
}

export function onCaptureRequest(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
