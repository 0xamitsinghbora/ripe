import * as Sentry from "@sentry/node";
import { sanitizeEventProperties } from "../../../shared/analytics";

export type ServerSentry = {
  readonly enabled: boolean;
  captureException: (
    error: unknown,
    context?: {
      userId?: string;
      distinctId?: string;
      tags?: Record<string, string>;
      extra?: Record<string, unknown>;
    },
  ) => void;
  close: () => Promise<void>;
};

export type CreateServerSentryOptions = {
  dsn?: string;
  environment?: string;
  tracesSampleRate?: number;
  disabled?: boolean;
};

export function createServerSentry(options: CreateServerSentryOptions = {}): ServerSentry {
  const dsn = options.dsn?.trim();
  if (options.disabled || !dsn) {
    return {
      enabled: false,
      captureException: () => undefined,
      close: () => Promise.resolve(),
    };
  }

  Sentry.init({
    dsn,
    environment: options.environment ?? process.env.NODE_ENV ?? "development",
    tracesSampleRate: options.tracesSampleRate ?? 0.1,
    beforeSend(event) {
      if (event.request?.headers) {
        const headers = { ...event.request.headers };
        delete headers.authorization;
        delete headers.cookie;
        delete headers["x-app-attest"];
        delete headers["x-play-integrity"];
        event.request.headers = headers;
      }
      return event;
    },
  });

  return {
    enabled: true,
    captureException(error, context) {
      try {
        Sentry.withScope((scope) => {
          const id = context?.userId ?? context?.distinctId;
          if (id) scope.setUser({ id });
          if (context?.tags) {
            for (const [k, v] of Object.entries(context.tags)) {
              scope.setTag(k, v);
            }
          }
          if (context?.extra) {
            scope.setExtras(sanitizeEventProperties(context.extra));
          }
          Sentry.captureException(error);
        });
      } catch {
        // Error reporting must never crash request handling.
      }
    },
    async close() {
      await Sentry.close(2_000).catch(() => false);
    },
  };
}
