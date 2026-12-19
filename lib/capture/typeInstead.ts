import type { Router } from "expo-router";
import { requestCapture } from "./captureBus";

/** Today's bar is under the closing screen; it can take the keyboard once that has gone. */
const CLOSE_MS = 350;

/** Back to Today with the keyboard open in the capture bar. */
export default function typeInstead(router: Router): void {
  router.dismissTo("/app");
  setTimeout(() => {
    requestCapture("type");
  }, CLOSE_MS);
}
