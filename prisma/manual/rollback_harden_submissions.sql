-- Rolls back only the *_harden_submissions migration.
-- Deletes the stored GitHub account ids and re-opens the rename loophole.
-- Deploy the previous app code BEFORE running this: the newer Prisma client reads
-- the github_id columns and fails once they are gone.

BEGIN;

ALTER TABLE public.submissions
  DROP CONSTRAINT IF EXISTS submissions_answer_length_check,
  DROP CONSTRAINT IF EXISTS submissions_repo_name_check,
  DROP CONSTRAINT IF EXISTS submissions_submitted_id_check;
DROP INDEX IF EXISTS public.submissions_github_id_cycle_key;
ALTER TABLE public.submissions DROP COLUMN IF EXISTS github_id;
ALTER TABLE public.profiles DROP COLUMN IF EXISTS github_id;
DELETE FROM public._prisma_migrations WHERE migration_name LIKE '%\_harden\_submissions';

COMMIT;
