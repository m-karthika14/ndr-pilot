/**
 * @file Loads and validates configuration from environment variables.
 *
 * Connected to: `server.ts` calls `loadConfig()` once and passes plain values to
 * the other modules, so no other file reads `process.env`.
 */
import { z } from "zod";

/** Schema for every environment variable the server understands. */
const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3000),
  TMS_BASE_URL: z.url().default("https://d2fx6o52qv8n2b.cloudfront.net"),
  TMS_API_KEY: z.string().default(""),
  MONGODB_URI: z.string().default(""),
  GROQ_API_KEY: z.string().default(""),
  MONGODB_DB: z.string().default("ndrpilot"),
  ENCRYPTION_KEY: z.string().default(""),
  ENABLE_EVAL_HOOKS: z.stringbool().default(false),
  /** Demo login for the ops console; documented in the README. */
  OPS_PASSWORD: z.string().min(6).default("ndrpilot-demo"),
  /** Assumptions for cost per rescue. 600 is about a 7 USD server. */
  USD_TO_INR: z.coerce.number().positive().default(88),
  HOSTING_INR_PER_MONTH: z.coerce.number().min(0).default(600),
  AUTO_OUTREACH_LIMIT: z.coerce.number().int().min(0).default(25),
  REMINDER_AFTER_SECONDS: z.coerce.number().int().positive().default(1800),
  WRITE_RETRY_AFTER_SECONDS: z.coerce.number().int().positive().default(300),
  NO_RESPONSE_AFTER_SECONDS: z.coerce.number().int().positive().default(86400),
  NDR_POLL_INTERVAL_SECONDS: z.coerce.number().int().min(0).default(300),
});

/** Validated server configuration. */
export type AppConfig = z.infer<typeof envSchema>;

/**
 * Validates the environment and returns typed configuration.
 *
 * @param source Variables to read; defaults to the process environment.
 * @throws if a variable has an invalid value, so the server fails at start-up.
 */
export function loadConfig(source: NodeJS.ProcessEnv = process.env): AppConfig {
  return envSchema.parse(source);
}
