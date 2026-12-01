import { readFileSync } from "node:fs";
import path from "node:path";
import { parseEnv } from "node:util";

const LOCAL_HOSTS = ["127.0.0.1", "localhost"];
const LOCAL_SUPABASE = "http://127.0.0.1:54321";

/** `URL.parse` for Node 20: null instead of a throw. */
export function parseUrl(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/** Throws unless the database, Supabase and GitHub addresses are all local. */
export function assertLocalEnv(env: Record<string, string | undefined>) {
  // DIRECT_URL is optional here; DATABASE_URL is not.
  for (const key of ["DATABASE_URL", "DIRECT_URL"]) {
    const value = env[key];
    if (key === "DIRECT_URL" && !value) continue;
    // The value is never printed: it holds the database password.
    const url = parseUrl(value ?? "");
    // A ?host= parameter overrides the hostname in Postgres connection strings.
    if (!url || !LOCAL_HOSTS.includes(url.hostname) || url.searchParams.has("host")) {
      throw new Error(`E2E aborted: ${key} must point at 127.0.0.1 or localhost`);
    }
  }
  if (env.NEXT_PUBLIC_SUPABASE_URL !== LOCAL_SUPABASE) {
    throw new Error(`E2E aborted: NEXT_PUBLIC_SUPABASE_URL must be ${LOCAL_SUPABASE}`);
  }
  // Unset would mean the real GitHub.
  for (const key of ["GITHUB_API_URL", "GITHUB_OAUTH_URL"]) {
    const url = parseUrl(env[key] ?? "");
    if (url?.protocol !== "http:" || !LOCAL_HOSTS.includes(url.hostname)) {
      throw new Error(`E2E aborted: ${key} must be a local http address`);
    }
  }
}

/** Reads .env.test, checks it, and makes it win over anything the shell exported. */
export function loadTestEnv(): Record<string, string> {
  const file = path.resolve(__dirname, "..", ".env.test");
  const env = parseEnv(readFileSync(file, "utf8")) as Record<string, string>;
  assertLocalEnv(env);
  Object.assign(process.env, env);
  return env;
}
