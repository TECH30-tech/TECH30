-- CreateEnum
CREATE TYPE "member_status" AS ENUM ('pending', 'probationary', 'member');

-- AlterTable
ALTER TABLE "profiles" ADD COLUMN     "bio" TEXT,
ADD COLUMN     "cohort" INTEGER,
ADD COLUMN     "custom_sigil" BOOLEAN[] DEFAULT ARRAY[]::BOOLEAN[],
ADD COLUMN     "headline" TEXT,
ADD COLUMN     "is_admin" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "links" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "status" "member_status" NOT NULL DEFAULT 'pending',
ADD COLUMN     "status_changed_at" TIMESTAMPTZ(6),
ADD COLUMN     "status_changed_by" UUID;

-- CreateIndex
CREATE INDEX "profiles_status_idx" ON "profiles"("status");
