/**
 * Whether the last request reached the server. There is no network package in
 * the app: every API call reports here, so "offline" means what the user
 * feels, also behind a Wi-Fi login page or with the server down.
 */
type Listener = () => void;

let online = true;
const listeners = new Set<Listener>();

export function isOnline(): boolean {
  return online;
}

export function reportReachable(reachable: boolean): void {
  if (reachable === online) return;
  online = reachable;
  for (const listener of listeners) listener();
}

export function subscribeToOnline(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
