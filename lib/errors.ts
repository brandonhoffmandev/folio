export type ErrorCode =
  | "unauthenticated"
  | "unavailable"
  | "forbidden"
  | "invalid"
  | "conflict"
  | "too_large"
  | "unsupported";

/**
 * An error that is safe to show to the user. Anything else that escapes a
 * Server Action is logged and replaced with a generic message.
 */
export class AppError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "AppError";
  }
}

/**
 * "Unavailable" deliberately covers both "doesn't exist" and "you have no
 * access", so document ids can't be probed. "Forbidden" is only used when the
 * user can already see the document but their role doesn't allow the action.
 */
export const unavailable = () =>
  new AppError("unavailable", "This document doesn't exist or hasn't been shared with you.");

export const forbidden = (what: string) => new AppError("forbidden", `Your role doesn't allow you to ${what}.`);

export type Result<T> = { ok: true; data: T } | { ok: false; code: ErrorCode | "server"; message: string };

export async function toResult<T>(work: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, data: await work() };
  } catch (err) {
    if (err instanceof AppError) return { ok: false, code: err.code, message: err.message };
    // Let Next.js control-flow errors (redirect, notFound) propagate.
    if (isNextControlFlow(err)) throw err;
    console.error("[folio] unexpected error", err);
    return { ok: false, code: "server", message: "Something went wrong on our side. Please try again." };
  }
}

function isNextControlFlow(err: unknown): boolean {
  const digest = (err as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && (digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK"));
}
