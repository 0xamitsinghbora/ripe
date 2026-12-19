import type { Router } from "expo-router";
import goHome from "@/lib/ui/goHome";
import { requestCapture, type CaptureRequest } from "./captureBus";

/** Today's bar is under the closing screen; it can take the keyboard once that has gone. */
const CLOSE_MS = 350;

/** Back to Today with the capture bar ready: its keyboard open, or listening. */
export default function typeInstead(router: Router, request: CaptureRequest = "type"): void {
  goHome(router);
  setTimeout(() => {
    requestCapture(request);
  }, CLOSE_MS);
}
