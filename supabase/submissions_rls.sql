-- /apply: grants and RLS policies. Run after the add_submissions migration.
-- Idempotent: safe to re-run.
--
-- A signed-in account can select, insert and update only its own row, and only
-- while apply_config says that row's cycle is open. A submitted row cannot be
-- changed by the account. No delete.
--
-- IMPORTANT: these rules bind the `authenticated` role only. The app switches to
-- it with asAccount() (lib/apply/db.ts). Any other Prisma query runs as the table
-- owner (BYPASSRLS), so it must check ownership and the deadline itself.
--
-- Open or change the cycle by hand (no row = applications closed):
--   INSERT INTO apply_config (cycle, deadline) VALUES (1, 'YYYY-MM-DD 23:59:59+05:30')
--   ON CONFLICT (id) DO UPDATE SET cycle = excluded.cycle, deadline = excluded.deadline;

BEGIN;

ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.apply_config ENABLE ROW LEVEL SECURITY;

-- profiles holds github_login and github_id, which decide who may submit what.
-- No Supabase role gets any access; the app reads and writes it as the owner.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.profiles FROM anon, authenticated;

-- Supabase grants everything on new tables to these roles by default.
REVOKE ALL ON public.submissions, public.apply_config FROM anon, authenticated;

GRANT SELECT ON public.apply_config, public.submissions TO authenticated;
-- github_login, github_id, repo_snapshot, status and submitted_at are server-only: not granted.
GRANT INSERT (user_id, cycle, repo_owner, repo_name, parts, hardest_problem) ON public.submissions TO authenticated;
GRANT UPDATE (repo_owner, repo_name, parts, hardest_problem) ON public.submissions TO authenticated;

DROP POLICY IF EXISTS apply_config_read ON public.apply_config;
CREATE POLICY apply_config_read ON public.apply_config
  FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS submissions_select_own ON public.submissions;
CREATE POLICY submissions_select_own ON public.submissions
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.apply_config c WHERE c.cycle = submissions.cycle AND now() < c.deadline)
  );

DROP POLICY IF EXISTS submissions_insert_own ON public.submissions;
CREATE POLICY submissions_insert_own ON public.submissions
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.apply_config c WHERE c.cycle = submissions.cycle AND now() < c.deadline)
  );

DROP POLICY IF EXISTS submissions_update_own ON public.submissions;
CREATE POLICY submissions_update_own ON public.submissions
  FOR UPDATE TO authenticated
  USING (
    status = 'draft'
    AND user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.apply_config c WHERE c.cycle = submissions.cycle AND now() < c.deadline)
  )
  WITH CHECK (
    status = 'draft'
    AND user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.apply_config c WHERE c.cycle = submissions.cycle AND now() < c.deadline)
  );

COMMIT;
