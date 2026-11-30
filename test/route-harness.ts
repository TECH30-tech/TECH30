// Shared setup for route tests: fake env, session, database and fetch.
// Import this before loading any route (routes are loaded with `await import`).
import { NextRequest } from 'next/server';

export const ORIGIN = 'https://portal.test';
export const SECRETS = {
  GITHUB_TOKEN: 'canary-github-token',
  GITHUB_CLIENT_SECRET: 'canary-client-secret',
  SUPABASE_SECRET_KEY: 'canary-supabase-secret-key',
};

Object.assign(process.env, {
  NEXT_PUBLIC_SUPABASE_URL: 'https://project.supabase.test',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'publishable-key-for-tests',
  NEXT_PUBLIC_APP_URL: ORIGIN,
  DATABASE_URL: 'postgresql://u:p@127.0.0.1:1/none',
  GITHUB_CLIENT_ID: 'client-id',
  ...SECRETS,
});

export const session: { user: { id: string; email: string } | null } = { user: null };
export const profiles = new Map<string, { githubLogin: string | null }>();
export const updates: { id: string; githubLogin: string; githubId: string }[] = [];

(globalThis as unknown as { __prismaClient: unknown }).__prismaClient = {
  profile: {
    findUnique: async ({ where }: { where: { id: string } }) => profiles.get(where.id) ?? null,
    update: async ({ where, data }: { where: { id: string }; data: { githubLogin: string; githubId: string } }) => {
      updates.push({ id: where.id, ...data });
      profiles.set(where.id, { githubLogin: data.githubLogin });
    },
  },
};

// Replace the cookie-reading session module before any route requires it.
const sessionModule = require.resolve('../lib/supabase/server');
require.cache[sessionModule] = {
  id: sessionModule,
  filename: sessionModule,
  loaded: true,
  exports: { getSessionUser: async () => session.user },
} as unknown as NodeJS.Module;

export function signIn(githubLogin: string | null = 'octocat') {
  const id = crypto.randomUUID();
  session.user = { id, email: `${id}@test.local` };
  profiles.set(id, { githubLogin });
  return id;
}

export const calls: { url: string; init?: RequestInit }[] = [];

/** Every outbound request goes to `handler`; nothing reaches the network. */
export function mockFetch(handler: (url: URL, init?: RequestInit) => Response) {
  calls.length = 0;
  globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
    calls.push({ url: String(input), init });
    return handler(new URL(String(input)), init);
  }) as typeof fetch;
}

export function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new NextRequest(ORIGIN + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGIN, ...headers },
    body: JSON.stringify(body),
  });
}
