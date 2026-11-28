-- Bootstrap the first admin by hand in the Supabase SQL editor.
-- No page or API in the app is allowed to set is_admin.
--
-- 1. Replace 'you@example.com' with the admin's Google account email.
-- 2. Run the statement.
-- 3. Verify with: SELECT email, is_admin, status FROM profiles WHERE is_admin = true;

UPDATE "profiles"
SET
  "is_admin" = true,
  "status" = 'member',
  "status_changed_at" = now(),
  "status_changed_by" = 'manual'
WHERE "email" = 'you@example.com';
