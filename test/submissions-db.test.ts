// Database rules for /apply: constraints, grants and RLS. Needs a LOCAL Supabase
// database with the migrations and supabase/submissions_rls.sql applied.
// Skipped unless APPLY_TEST_DATABASE_URL is set. Every test rolls back.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, describe } from 'node:test';
import { Prisma, PrismaClient } from '@prisma/client';

const url = process.env.APPLY_TEST_DATABASE_URL;
if (url && !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)) {
  throw new Error('APPLY_TEST_DATABASE_URL must point at a local database');
}

const RLS_DENIED = '42501';
const UNIQUE = '23505';
const CHECK = '23514';
const ROLLBACK = new Error('rollback');

describe('submissions database rules', { skip: url ? false : 'APPLY_TEST_DATABASE_URL not set' }, () => {
  const db = url ? new PrismaClient({ datasourceUrl: url }) : (null as unknown as PrismaClient);
  after(async () => {
    await db?.$disconnect();
  });

  type Tx = Prisma.TransactionClient;
  const run = (tx: Tx, sql: string) => tx.$executeRawUnsafe(sql);
  const count = async (tx: Tx, where: string) => {
    const rows = await tx.$queryRawUnsafe<{ n: number }[]>(`SELECT count(*)::int AS n FROM submissions WHERE ${where}`);
    return rows[0].n;
  };

  // Acts as a signed-in account the way the Supabase Data API does.
  async function asUser(tx: Tx, id: string) {
    await run(tx, 'SET LOCAL ROLE authenticated');
    await tx.$queryRawUnsafe(`SELECT set_config('request.jwt.claims', '${JSON.stringify({ sub: id, role: 'authenticated' })}', true)::text`);
  }
  const asOwner = (tx: Tx) => run(tx, 'RESET ROLE');

  // The statement must fail with this Postgres error code; the transaction stays usable.
  async function fails(tx: Tx, code: string, sql: string) {
    await run(tx, 'SAVEPOINT expect_failure');
    await assert.rejects(run(tx, sql), (error: unknown) => {
      assert.ok(error instanceof Prisma.PrismaClientKnownRequestError, String(error));
      assert.equal(error.meta?.code, code, String(error.meta?.message));
      return true;
    });
    await run(tx, 'ROLLBACK TO SAVEPOINT expect_failure');
  }

  const insert = (userId: string, cycle = 1) =>
    `INSERT INTO submissions (user_id, cycle, parts) VALUES ('${userId}', ${cycle}, 'mine')`;
  const setDeadline = (tx: Tx, offset: string) =>
    run(tx, `INSERT INTO apply_config (cycle, deadline) VALUES (1, now() + interval '${offset}')
             ON CONFLICT (id) DO UPDATE SET cycle = excluded.cycle, deadline = excluded.deadline`);

  // Two accounts, cycle 1 open, everything undone afterwards.
  async function scenario(body: (tx: Tx, a: string, b: string) => Promise<void>) {
    await assert.rejects(
      db.$transaction(async (tx) => {
        const [a, b] = [randomUUID(), randomUUID()];
        for (const id of [a, b]) {
          await run(tx, `INSERT INTO profiles (id, email, updated_at) VALUES ('${id}', '${id}@test.local', now())`);
        }
        await setDeadline(tx, '1 day');
        await body(tx, a, b);
        throw ROLLBACK;
      }),
      (error: unknown) => {
        if (error !== ROLLBACK) throw error;
        return true;
      },
    );
  }

  test('an account reads and edits its own row', () =>
    scenario(async (tx, a) => {
      await asUser(tx, a);
      assert.equal(await run(tx, insert(a)), 1);
      assert.equal(await run(tx, `UPDATE submissions SET parts = 'edited' WHERE user_id = '${a}'`), 1);
      assert.equal(await count(tx, `user_id = '${a}' AND parts = 'edited'`), 1);
    }));

  test('a draft repository is writable, a submitted row is not', () =>
    scenario(async (tx, a) => {
      await asUser(tx, a);
      await run(tx, insert(a));
      assert.equal(await run(tx, `UPDATE submissions SET repo_owner = 'acme', repo_name = 'rocket'`), 1);
      await asOwner(tx);
      await run(tx, `UPDATE submissions SET status = 'submitted', github_login = '${a}', github_id = '${a}' WHERE user_id = '${a}'`);
      await asUser(tx, a);
      assert.equal(await run(tx, `UPDATE submissions SET parts = 'changed'`), 0);
      assert.equal(await count(tx, `status = 'submitted' AND parts = 'mine'`), 1);
    }));

  test("A cannot read or write B's row", () =>
    scenario(async (tx, a, b) => {
      await asUser(tx, b);
      await run(tx, insert(b));
      await asOwner(tx);
      await asUser(tx, a);
      assert.equal(await count(tx, 'true'), 0);
      assert.equal(await run(tx, `UPDATE submissions SET parts = 'stolen' WHERE user_id = '${b}'`), 0);
      await fails(tx, RLS_DENIED, insert(b, 1));
      await fails(tx, RLS_DENIED, `DELETE FROM submissions WHERE user_id = '${b}'`);
      await asOwner(tx);
      assert.equal(await count(tx, `user_id = '${b}' AND parts = 'mine'`), 1);
    }));

  test('anonymous visitors have no access', () =>
    scenario(async (tx, a) => {
      await run(tx, 'SET LOCAL ROLE anon');
      await fails(tx, RLS_DENIED, 'SELECT * FROM submissions');
      await fails(tx, RLS_DENIED, insert(a));
    }));

  test('an account reads its own rows whatever the cycle or deadline, and nobody else', () =>
    scenario(async (tx, a, b) => {
      await run(tx, insert(a, 1));
      await run(tx, insert(a, 2));
      await run(tx, insert(b, 1));
      await setDeadline(tx, '-1 day');
      await asUser(tx, a);
      assert.equal(await count(tx, 'true'), 2);
      assert.equal(await count(tx, `user_id = '${b}'`), 0);
      await asOwner(tx);
      await run(tx, 'DELETE FROM apply_config');
      await asUser(tx, a);
      assert.equal(await count(tx, 'true'), 2);
    }));

  test('writes after the deadline fail', () =>
    scenario(async (tx, a, b) => {
      await asUser(tx, a);
      await run(tx, insert(a));
      await asOwner(tx);
      await setDeadline(tx, '-1 second');
      await asUser(tx, a);
      assert.equal(await run(tx, `UPDATE submissions SET parts = 'late'`), 0);
      assert.equal(await count(tx, `user_id = '${a}'`), 1, 'still readable after the deadline');
      await asOwner(tx);
      assert.equal(await count(tx, `user_id = '${a}' AND parts = 'mine'`), 1);
      await asUser(tx, b);
      await fails(tx, RLS_DENIED, insert(b));
    }));

  test('nothing is writable without an open cycle', () =>
    scenario(async (tx, a) => {
      await asUser(tx, a);
      await fails(tx, RLS_DENIED, insert(a, 2));
      await asOwner(tx);
      await run(tx, 'DELETE FROM apply_config');
      await asUser(tx, a);
      await fails(tx, RLS_DENIED, insert(a));
    }));

  test('an account cannot move the deadline', () =>
    scenario(async (tx, a) => {
      await asUser(tx, a);
      await fails(tx, RLS_DENIED, `UPDATE apply_config SET deadline = now() + interval '1 year'`);
    }));

  test('server-only columns are not writable by an account', () =>
    scenario(async (tx, a) => {
      await asUser(tx, a);
      await run(tx, insert(a));
      for (const set of [
        `github_login = 'someone'`,
        `github_id = '1'`,
        `status = 'submitted'`,
        `submitted_at = now()`,
        `repo_snapshot = '{}'`,
        'cycle = 2',
        `user_id = '${a}'`,
      ]) {
        await fails(tx, RLS_DENIED, `UPDATE submissions SET ${set}`);
      }
      await asOwner(tx);
      await run(tx, `DELETE FROM submissions WHERE user_id = '${a}'`);
      await asUser(tx, a);
      await fails(tx, RLS_DENIED, `INSERT INTO submissions (user_id, cycle, github_login) VALUES ('${a}', 1, 'someone')`);
      await fails(tx, RLS_DENIED, `INSERT INTO submissions (user_id, cycle, status) VALUES ('${a}', 1, 'submitted')`);
    }));

  test('one row per account per cycle', () =>
    scenario(async (tx, a) => {
      await asUser(tx, a);
      await run(tx, insert(a));
      await fails(tx, UNIQUE, insert(a));
      await asOwner(tx);
      assert.equal(await run(tx, insert(a, 2)), 1);
    }));

  test('one row per GitHub login per cycle, stored lowercase', () =>
    scenario(async (tx, a, b) => {
      await run(tx, `INSERT INTO submissions (user_id, cycle, github_login) VALUES ('${a}', 1, 'octocat')`);
      await fails(tx, UNIQUE, `INSERT INTO submissions (user_id, cycle, github_login) VALUES ('${b}', 1, 'octocat')`);
      await fails(tx, CHECK, `INSERT INTO submissions (user_id, cycle, github_login) VALUES ('${b}', 1, 'OctoCat')`);
      assert.equal(await run(tx, `INSERT INTO submissions (user_id, cycle, github_login) VALUES ('${b}', 2, 'octocat')`), 1);
    }));

  test('submitted requires a GitHub login, and status is limited', () =>
    scenario(async (tx, a) => {
      await fails(tx, CHECK, `INSERT INTO submissions (user_id, cycle, status) VALUES ('${a}', 1, 'submitted')`);
      await run(tx, insert(a));
      const mine = `WHERE user_id = '${a}'`;
      await fails(tx, CHECK, `UPDATE submissions SET status = 'submitted' ${mine}`);
      await fails(tx, CHECK, `UPDATE submissions SET status = 'approved' ${mine}`);
      await fails(tx, CHECK, `UPDATE submissions SET status = 'submitted', github_login = '${a}' ${mine}`);
      assert.equal(await run(tx, `UPDATE submissions SET status = 'submitted', github_login = '${a}', github_id = '${a}' ${mine}`), 1);
      await fails(tx, CHECK, `UPDATE submissions SET github_login = NULL ${mine}`);
    }));

  test('one row per GitHub account id per cycle', () =>
    scenario(async (tx, a, b) => {
      await run(tx, `INSERT INTO submissions (user_id, cycle, github_id) VALUES ('${a}', 1, '${a}')`);
      await fails(tx, UNIQUE, `INSERT INTO submissions (user_id, cycle, github_id) VALUES ('${b}', 1, '${a}')`);
      assert.equal(await run(tx, `INSERT INTO submissions (user_id, cycle, github_id) VALUES ('${b}', 2, '${a}')`), 1);
    }));

  test('the database limits answers and repository names', () =>
    scenario(async (tx, a) => {
      await asUser(tx, a);
      await run(tx, insert(a));
      for (const set of [
        `parts = repeat('x', 401)`,
        `hardest_problem = repeat('x', 401)`,
        `repo_owner = '<script>'`,
        `repo_owner = repeat('o', 40)`,
        `repo_name = 'a/b'`,
        `repo_name = repeat('r', 101)`,
      ]) {
        await fails(tx, CHECK, `UPDATE submissions SET ${set}`);
      }
      assert.equal(await run(tx, `UPDATE submissions SET parts = repeat('x', 400), repo_owner = 'a-b', repo_name = '.github'`), 1);
    }));

  test('Supabase roles have no access to profiles', () =>
    scenario(async (tx, a) => {
      for (const role of ['anon', 'authenticated']) {
        await run(tx, `SET LOCAL ROLE ${role}`);
        await fails(tx, RLS_DENIED, 'SELECT email FROM profiles');
        await fails(tx, RLS_DENIED, `UPDATE profiles SET github_login = 'stolen' WHERE id = '${a}'`);
        await asOwner(tx);
      }
    }));

  test('no table forces RLS, and only the /apply tables have policies', () =>
    scenario(async (tx) => {
      const forced = await tx.$queryRaw<unknown[]>`
        SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relforcerowsecurity`;
      assert.deepEqual(forced, []);
      const policies = await tx.$queryRaw<{ name: string }[]>`
        SELECT (tablename || '.' || policyname) AS name FROM pg_policies WHERE schemaname = 'public' ORDER BY 1`;
      assert.deepEqual(policies.map((p) => p.name), [
        'apply_config.apply_config_read',
        'submissions.submissions_insert_own',
        'submissions.submissions_select_own',
        'submissions.submissions_update_own',
      ]);
    }));

  test('updated_at is maintained by the database', () =>
    scenario(async (tx, a) => {
      await run(tx, `INSERT INTO submissions (user_id, cycle, updated_at) VALUES ('${a}', 1, '2000-01-01')`);
      await run(tx, `UPDATE submissions SET parts = 'x', updated_at = '2000-01-01' WHERE user_id = '${a}'`);
      assert.equal(await count(tx, `user_id = '${a}' AND updated_at = now()`), 1);
    }));

  test('the config table holds one row only', () =>
    scenario(async (tx) => {
      await fails(tx, CHECK, 'INSERT INTO apply_config (id, cycle, deadline) VALUES (false, 9, now())');
      await fails(tx, UNIQUE, 'INSERT INTO apply_config (cycle, deadline) VALUES (9, now())');
    }));

  test('deleting a profile removes its submissions', () =>
    scenario(async (tx, a) => {
      await run(tx, insert(a));
      await run(tx, `DELETE FROM profiles WHERE id = '${a}'`);
      assert.equal(await count(tx, `user_id = '${a}'`), 0);
    }));
});
