/**
 * An error whose message is safe to show to the user. Route handlers turn it into
 * `{ error, data }` JSON with the given status; anything else becomes a generic 500.
 */
export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public data?: unknown,
    /** Extra response headers, e.g. `Retry-After` on a 429. */
    public headers?: Record<string, string>,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

/** Shorthand for the 404 every "load this row" lookup throws when the row is missing. */
export function notFound(message = "Not found"): HttpError {
  return new HttpError(404, message);
}
