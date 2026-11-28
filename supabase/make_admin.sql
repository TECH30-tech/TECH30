-- Bootstrap an admin by hand in the Supabase SQL editor.
-- In the app, only owners may grant or revoke admin.
--
-- 1. Replace 'you@example.com' with the admin's Google account email.
-- 2. Run the statement.
-- 3. Verify with: SELECT email, is_admin, is_owner, status FROM profiles WHERE is_admin = true;

UPDATE "profiles"
SET
  "is_admin" = true,
  "status" = 'member',
  "status_changed_at" = now(),
  "status_changed_by" = NULL
WHERE "email" = 'you@example.com';
