-- Rolls back migration 20261129135818_add_submissions and supabase/submissions_rls.sql.
-- DESTRUCTIVE: deletes every submission and every stored GitHub login. Back up first.
-- Deploy the previous app code BEFORE running this: the newer Prisma client reads
-- profiles.github_login and fails once the column is gone.

BEGIN;

DROP TABLE IF EXISTS public.submissions;
DROP TABLE IF EXISTS public.apply_config;
DROP FUNCTION IF EXISTS public.submissions_set_updated_at();
ALTER TABLE public.profiles DROP COLUMN IF EXISTS github_login;
DELETE FROM public._prisma_migrations WHERE migration_name = '20261129135818_add_submissions';

COMMIT;
