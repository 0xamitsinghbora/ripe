import type { Context, ErrorHandler } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { z } from "zod";
import type { ApiErrorBody, ApiErrorCode } from "../../shared/api";

const STATUS_BY_CODE: Record<ApiErrorCode, ContentfulStatusCode> = {
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  rate_limited: 429,
  payment_required: 402,
  invalid_code: 400,
  invalid_token: 400,
  not_food: 422,
  ai_unavailable: 503,
  upstream_failed: 502,
  internal: 500,
};

/** Throw from a handler to send a typed error body (see shared/api.ts). */
export class ApiError extends Error {
  constructor(
    readonly code: ApiErrorCode,
    message: string
  ) {
    super(message);
  }
}

export const errorHandler: ErrorHandler = (error, c) => {
  if (error instanceof ApiError) {
    return c.json<ApiErrorBody>(
      { error: { code: error.code, message: error.message } },
      STATUS_BY_CODE[error.code]
    );
  }
  console.error("[server] unhandled error", error);
  return c.json<ApiErrorBody>(
    { error: { code: "internal", message: "Something went wrong" } },
    500
  );
};

/** Parses and validates a JSON body, or throws a 400. */
export async function readJson<T extends z.ZodType>(
  c: Context,
  schema: T
): Promise<z.infer<T>> {
  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    throw new ApiError("bad_request", "Body must be JSON");
  }
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    const issue = parsed.error.issues.at(0);
    const where = issue?.path.length ? `${issue.path.join(".")}: ` : "";
    throw new ApiError("bad_request", `${where}${issue?.message ?? "Invalid body"}`);
  }
  return parsed.data;
}
