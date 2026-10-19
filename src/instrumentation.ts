import type { Instrumentation } from "next";
import { logError } from "@/lib/log";

/**
 * App-wide handler for anything a page, route handler or middleware throws
 * without catching. Next still answers with its 500 / error boundary; this
 * just makes sure each one leaves a structured line in the logs, carrying the
 * `digest` the error screen shows as its reference.
 *
 * Logs the method and path only — never the query string, headers or cookies.
 */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  logError("unhandled", error, {
    digest: (error as { digest?: string }).digest,
    method: request.method,
    path: request.path.split("?")[0],
    routeType: context.routeType,
    route: context.routePath,
  });
};
