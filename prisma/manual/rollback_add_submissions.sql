-- Removes everything /apply added: both migrations and supabase/submissions_rls.sql.
-- Row Level Security stays enabled on profiles, which is safe.
-- DESTRUCTIVE: deletes every submission and every stored GitHub login. Back up first.
-- Deploy the previous app code BEFORE running this: the newer Prisma client reads
-- profiles.github_login and fails once the column is gone.

BEGIN;

DROP TABLE IF EXISTS public.submissions;
DROP TABLE IF EXISTS public.apply_config;
DROP FUNCTION IF EXISTS public.submissions_set_updated_at();
ALTER TABLE public.profiles DROP COLUMN IF EXISTS github_login, DROP COLUMN IF EXISTS github_id;
DELETE FROM public._prisma_migrations
  WHERE migration_name = '20261129135818_add_submissions' OR migration_name LIKE '%\_harden\_submissions';

COMMIT;
