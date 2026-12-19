import type { ApiErrorBody, ApiErrorCode } from "@/shared/api";

/** Server error codes plus the two failures that never reach the server. */
export type ApiFailure = ApiErrorCode | "offline" | "timeout";

export class ApiRequestError extends Error {
  constructor(
    readonly code: ApiFailure,
    message: string,
    readonly status?: number
  ) {
    super(message);
    this.name = "ApiRequestError";
  }

  /** Worth retrying later without changing anything. */
  get isTransient(): boolean {
    return (
      this.code === "offline" ||
      this.code === "timeout" ||
      this.code === "ai_unavailable" ||
      this.code === "upstream_failed" ||
      this.code === "rate_limited" ||
      this.code === "internal"
    );
  }
}

export async function parseError(response: Response): Promise<ApiRequestError> {
  try {
    const body = (await response.json()) as Partial<ApiErrorBody>;
    if (body.error?.code) {
      return new ApiRequestError(body.error.code, body.error.message, response.status);
    }
  } catch {
    // Not our JSON (a proxy page, say); fall through.
  }
  return new ApiRequestError(
    response.status >= 500 ? "internal" : "bad_request",
    `HTTP ${response.status}`,
    response.status
  );
}

export function isOfflineError(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    (error.code === "offline" || error.code === "timeout")
  );
}

/** The server was never reached, or never answered: trying later can work. */
export function isUnreachable(error: unknown): boolean {
  return error instanceof ApiRequestError && (error.code === "offline" || error.code === "timeout");
}
