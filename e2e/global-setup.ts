// Resets the local database, creates the four users and saves their sessions.
import { PrismaClient } from "@prisma/client";
import { createClient } from "@supabase/supabase-js";
import { buildMemberId } from "../lib/member-id";
import { assertLocalEnv } from "./env";
import { saveSession } from "./session";
import { emailFor, USERS, type UserName } from "./users";

// Prisma's own bookkeeping. No migration inserts rows into any other table
// (test/e2e-reset.test.ts fails if one starts to).
const KEEP = ["_prisma_migrations"];

async function resetDatabase(db: PrismaClient) {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename::text FROM pg_tables WHERE schemaname = 'public'`;
  const list = tables
    .filter((t) => !KEEP.includes(t.tablename))
    .map((t) => `public."${t.tablename}"`);
  // No CASCADE: a kept table that references a truncated one must fail loudly.
  await db.$executeRawUnsafe(`TRUNCATE ${list.join(", ")} RESTART IDENTITY`);
  // The README's statement, with a deadline that cannot expire: applications open.
  await db.$executeRaw`
    INSERT INTO apply_config (cycle, deadline) VALUES (1, now() + interval '30 days')`;
}

export default async function globalSetup() {
  assertLocalEnv(process.env);
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const auth = createClient(url, process.env.SUPABASE_SECRET_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  }).auth.admin;
  const db = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });

  try {
    await resetDatabase(db);

    const names = Object.keys(USERS) as UserName[];
    // Every E2E account, also the throwaway ones a failed run left behind.
    for (let page = 1; ; page++) {
      const existing = await auth.listUsers({ page, perPage: 1000 });
      if (existing.error) throw existing.error;
      for (const user of existing.data.users) {
        if (!user.email?.endsWith("@e2e.test")) continue;
        const { error } = await auth.deleteUser(user.id);
        if (error) throw error;
      }
      if (existing.data.users.length < 1000) break;
    }

    // One password per run. Workers inherit it, so a test can sign in again.
    const password = (process.env.E2E_PASSWORD = crypto.randomUUID());
    for (const name of names) {
      const email = emailFor(name);
      const created = await auth.createUser({ email, password, email_confirm: true });
      if (created.error) throw created.error;
      const { id } = created.data.user;

      await db.profile.create({
        data: {
          id,
          email,
          name: `E2E ${name}`,
          branch: "CSE",
          year: 2,
          role: "Developer",
          cohort: new Date().getFullYear(),
          memberId: buildMemberId(id),
          ...USERS[name],
        },
      });
      await saveSession(name);
    }
  } finally {
    await db.$disconnect();
  }
}
