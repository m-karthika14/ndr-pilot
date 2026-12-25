/**
 * @file Checks that MongoDB and Groq are reachable with the keys in `.env`, and
 * lists the models the Groq key can use. Never prints a secret.
 * Run with `npm run check`.
 *
 * Connected to: uses `config/env`.
 */
import mongoose from "mongoose";
import { loadConfig } from "../src/config/env.js";

const config = loadConfig();
try {
  await mongoose.connect(config.MONGODB_URI, { serverSelectionTimeoutMS: 15_000 });
  console.log("MongoDB: connected, database =", mongoose.connection.name);
  await mongoose.disconnect();
} catch (error) {
  console.log("MongoDB: FAILED -", (error as Error).message.replace(/\/\/[^@]*@/g, "//***@"));
}

const response = await fetch("https://api.groq.com/openai/v1/models", {
  headers: { authorization: `Bearer ${config.GROQ_API_KEY}` },
});
console.log("Groq:", response.status);
if (response.ok) {
  const body = (await response.json()) as { data: { id: string }[] };
  console.log(body.data.map((m) => m.id).sort().join("\n"));
}
