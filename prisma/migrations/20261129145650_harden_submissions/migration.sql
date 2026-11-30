-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "github_id" TEXT;

-- AlterTable
ALTER TABLE "submissions" ADD COLUMN     "github_id" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "submissions_github_id_cycle_key" ON "submissions"("github_id", "cycle");

-- Hand-written below: Prisma cannot express check constraints.

-- The app already validates these; the database must too, for any other writer.
ALTER TABLE "submissions"
  ADD CONSTRAINT "submissions_answer_length_check"
    CHECK (char_length("parts") <= 400 AND char_length("hardest_problem") <= 400),
  ADD CONSTRAINT "submissions_repo_name_check"
    CHECK ("repo_owner" ~ '^[A-Za-z0-9-]{1,39}$' AND "repo_name" ~ '^[A-Za-z0-9._-]{1,100}$');

-- NOT VALID: enforced from now on, without failing on rows that already exist.
ALTER TABLE "submissions"
  ADD CONSTRAINT "submissions_submitted_id_check"
    CHECK ("status" = 'draft' OR "github_id" IS NOT NULL) NOT VALID;
