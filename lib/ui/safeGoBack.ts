import type { Href, Router } from "expo-router";

/** Pops the current route when history exists, else replaces with `fallback`. */
export default function safeGoBack(router: Router, fallback: Href = "/app"): void {
  if (router.canGoBack()) {
    router.back();
  } else {
    router.replace(fallback);
  }
}
