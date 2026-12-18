import { captureAnalyticsException } from "@/lib/analytics";
import { ApiRequestError } from "@/lib/api/errors";

const EXPECTED_API_ERROR_CODES = new Set([
  "offline",
  "timeout",
  "unauthorized",
  "forbidden",
  "rate_limited",
  "not_food",
]);

export default function logError(message: string, error: unknown) {
  console.error(
    message,
    error instanceof Error ? error.message : "Unknown error",
  );
  if (error instanceof ApiRequestError && EXPECTED_API_ERROR_CODES.has(error.code)) {
    return;
  }
  captureAnalyticsException(
    error instanceof Error ? error : new Error(message),
    { context: message },
  );
}
