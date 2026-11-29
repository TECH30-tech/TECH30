-- Defence in depth: enable Row Level Security on every table in the public
-- schema, including Prisma's migration tracking table. Loops over pg_tables so
-- tables added by later migrations are covered too. Idempotent: re-run after
-- every `prisma migrate deploy` that adds a table.
--
-- The browser-facing Supabase Data API is disabled for this project; the app
-- talks to Postgres only through Prisma. Enabling RLS with no policies means
-- anon/authenticated access via PostgREST will see nothing even if the Data API
-- were ever turned on.
--
-- IMPORTANT: the Postgres role used by Prisma must be the table owner or must
-- have BYPASSRLS, otherwise these empty RLS policies will block the app itself.
-- Do NOT use FORCE ROW LEVEL SECURITY: it would apply RLS to the owner too.

DO $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- Check: every row should show rowsecurity = true.
SELECT tablename, rowsecurity FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename;
