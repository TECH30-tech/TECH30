-- Bootstrap an owner by hand in the Supabase SQL editor.
-- There can be at most 2 owners at any time. This statement refuses to run
-- if 2 owners already exist. Owners are the only accounts that can grant
-- or revoke admin in the app.
--
-- 1. Replace 'you@example.com' with the owner's Google account email.
-- 2. Run the statement.
-- 3. Verify with: SELECT email, is_admin, is_owner, status FROM profiles WHERE is_owner = true;

UPDATE "profiles"
SET
  "is_owner" = true,
  "is_admin" = true,
  "status" = 'member',
  "status_changed_at" = now(),
  "status_changed_by" = NULL
WHERE
  "email" = 'you@example.com'
  AND (SELECT count(*) FROM "profiles" WHERE "is_owner" = true) < 2;
