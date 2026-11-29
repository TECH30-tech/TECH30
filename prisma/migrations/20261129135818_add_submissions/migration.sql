-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "github_login" TEXT;

-- CreateTable
CREATE TABLE "submissions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "cycle" INTEGER NOT NULL,
    "github_login" TEXT,
    "repo_owner" TEXT,
    "repo_name" TEXT,
    "repo_snapshot" JSONB,
    "parts" TEXT,
    "hardest_problem" TEXT,
    "status" TEXT NOT NULL DEFAULT 'draft',
    "submitted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "apply_config" (
    "id" BOOLEAN NOT NULL DEFAULT true,
    "cycle" INTEGER NOT NULL,
    "deadline" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "apply_config_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "submissions_user_id_cycle_key" ON "submissions"("user_id", "cycle");

-- CreateIndex
CREATE UNIQUE INDEX "submissions_github_login_cycle_key" ON "submissions"("github_login", "cycle");

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Hand-written below: Prisma cannot express these. Plain Postgres only (no auth.*
-- or Supabase roles), so the Prisma shadow database can still replay it.

-- Lowercase, so a case-only rename cannot get round unique (github_login, cycle).
ALTER TABLE "submissions"
  ADD CONSTRAINT "submissions_status_check" CHECK ("status" IN ('draft', 'submitted')),
  ADD CONSTRAINT "submissions_submitted_login_check" CHECK ("status" = 'draft' OR "github_login" IS NOT NULL),
  ADD CONSTRAINT "submissions_login_lowercase_check" CHECK ("github_login" = lower("github_login"));

ALTER TABLE "apply_config" ADD CONSTRAINT "apply_config_single_row_check" CHECK ("id");

CREATE FUNCTION "submissions_set_updated_at"() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

CREATE TRIGGER "submissions_set_updated_at" BEFORE UPDATE ON "submissions"
FOR EACH ROW EXECUTE FUNCTION "submissions_set_updated_at"();

-- Fail closed: no access through Supabase roles until supabase/submissions_rls.sql runs.
ALTER TABLE "submissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "apply_config" ENABLE ROW LEVEL SECURITY;
