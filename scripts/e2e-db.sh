#!/usr/bin/env bash
# Builds the LOCAL database the E2E suite needs, from nothing. Same steps locally and in CI:
#   1. supabase start            (local Docker stack only)
#   2. prisma migrate deploy     (against the local database only)
#   3. supabase/enable_rls.sql, then supabase/submissions_rls.sql
#   4. write .env.test from `supabase status` (no stored secrets)
# Safe to re-run. It never reads .env.local and never contacts a cloud project.
set -euo pipefail
cd "$(dirname "$0")/.."

is_local() { # $1 = connection string; true only for 127.0.0.1 / localhost, no ?host= override
  case "$1" in *"host="*) return 1 ;; esac
  local host="${1#*://}"; host="${host#*@}"; host="${host%%[:/?]*}"
  [ "$host" = "127.0.0.1" ] || [ "$host" = "localhost" ]
}

# Refuse before doing anything if the shell points at a non-local database.
for var in DATABASE_URL DIRECT_URL; do
  if [ -n "${!var:-}" ] && ! is_local "${!var}"; then
    echo "Refusing to run: $var is not 127.0.0.1 or localhost." >&2; exit 1
  fi
done

command -v docker >/dev/null || { echo "Docker is required." >&2; exit 1; }
command -v supabase >/dev/null || { echo "Supabase CLI is required." >&2; exit 1; }

# The app needs only Postgres and Auth (plus Kong and PostgREST in front); skip the rest to start faster.
supabase start -x imgproxy,edge-runtime,supavisor,studio,vector,logflare,realtime,storage-api,postgres-meta,mailpit

status="$(supabase status -o env)"
get() { printf '%s\n' "$status" | sed -n "s/^$1=\"\(.*\)\"$/\1/p"; }
api_url="$(get API_URL)"; db_url="$(get DB_URL)"
publishable="$(get PUBLISHABLE_KEY)"; secret="$(get SECRET_KEY)"
[ "$api_url" = "http://127.0.0.1:54321" ] || { echo "Supabase API is not http://127.0.0.1:54321" >&2; exit 1; }
is_local "$db_url" || { echo "Supabase DB_URL is not local." >&2; exit 1; }
[ -n "$publishable" ] && [ -n "$secret" ] || { echo "supabase status gave no keys." >&2; exit 1; }

# Stop Prisma from picking up any .env file; only these variables count.
export DATABASE_URL="$db_url" DIRECT_URL="$db_url"
run_sql() { npx prisma db execute --file "$1" --url "$db_url" >/dev/null; }

npx prisma migrate deploy
run_sql supabase/enable_rls.sql
run_sql supabase/submissions_rls.sql

# Same keys as the old hand-made file. GitHub values point at e2e/fake-github-server.ts.
umask 077
cat > .env.test <<EOF
DATABASE_URL="$db_url"
DIRECT_URL="$db_url"
NEXT_PUBLIC_SUPABASE_URL=$api_url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$publishable
SUPABASE_SECRET_KEY=$secret
NEXT_PUBLIC_APP_URL="http://localhost:3000"
RATE_LIMIT_RPM="1000"
NEXT_PUBLIC_BRAND_DOMAIN=http://localhost:3000

# Fake GitHub server for E2E. None of these are real credentials.
GITHUB_API_URL=http://127.0.0.1:3101
GITHUB_OAUTH_URL=http://127.0.0.1:3101
GITHUB_TOKEN=e2e-fake-token
GITHUB_CLIENT_ID=e2e-fake-client-id
GITHUB_CLIENT_SECRET=e2e-fake-client-secret
EOF
echo "Local E2E database ready. .env.test written."
