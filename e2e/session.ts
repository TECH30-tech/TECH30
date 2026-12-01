import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { createServerClient } from "@supabase/ssr";
import { emailFor, storageStateFor } from "./users";

/** Signs the email in and returns the session cookies, in the app's own format. */
export async function sessionCookies(email: string) {
  const jar = new Map<string, { value: string; maxAge?: number }>();
  // @supabase/ssr writes the cookies itself, so their format matches the app's.
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => [...jar].map(([name, { value }]) => ({ name, value })),
        setAll: (cookies) => {
          for (const { name, value, options } of cookies) {
            if (value) jar.set(name, { value, maxAge: options.maxAge });
            else jar.delete(name);
          }
        },
      },
    },
  );
  const { error } = await supabase.auth.signInWithPassword({ email, password: process.env.E2E_PASSWORD! });
  if (error) throw error;
  if (jar.size === 0) throw new Error(`No session cookie for ${email}`);

  const now = Math.floor(Date.now() / 1000);
  return [...jar].map(([name, { value, maxAge }]) => ({
    name,
    value,
    domain: "localhost",
    path: "/",
    expires: maxAge ? now + maxAge : -1,
    httpOnly: false,
    secure: false,
    sameSite: "Lax" as const,
  }));
}

/** Signs the user in and saves the session as their Playwright storage state. */
export async function saveSession(name: string) {
  const cookies = await sessionCookies(emailFor(name));
  const file = storageStateFor(name);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify({ cookies, origins: [] }));
}
