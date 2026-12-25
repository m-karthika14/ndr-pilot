/**
 * @file Structured logger with PII redaction.
 *
 * Connected to: used by `server.ts`, `TmsHttpClient` and `NdrPoller`.
 * Rule: log identifiers (AWB, NDR id) only. The redaction list below is a second
 * line of defence in case a customer object or API key is logged by mistake.
 */
import { pino, type Logger } from "pino";

/** Object paths that are replaced with "[redacted]" before a line is written. */
const REDACTED_PATHS = [
  "phone", "address", "customer", "apiKey", "tms_api_key", "authorization",
  "*.phone", "*.address", "*.customer", "*.apiKey", "*.tms_api_key", "*.authorization",
];

/** Creates the application logger. */
export function createLogger(level = "info"): Logger {
  return pino({ level, redact: { paths: REDACTED_PATHS, censor: "[redacted]" } });
}

export type { Logger };
