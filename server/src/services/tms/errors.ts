/**
 * @file The two ways a TMS call can fail.
 *
 * Connected to: thrown by `TmsHttpClient`; `TmsActionService` treats them
 * differently, which is the basis of safe write-backs.
 */

/** The TMS answered and refused the request (4xx). Retrying cannot help. */
export class TmsRejectedError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "TmsRejectedError";
  }
}

/**
 * Every attempt failed with a network error, timeout, 429 or 5xx.
 * For a write this means the outcome is unknown, not that nothing happened.
 */
export class TmsUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TmsUnavailableError";
  }
}
