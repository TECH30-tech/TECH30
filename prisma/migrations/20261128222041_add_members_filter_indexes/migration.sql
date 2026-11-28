-- CreateIndex
CREATE INDEX "profiles_status_name_idx" ON "profiles"("status", "name");

-- CreateIndex
CREATE INDEX "profiles_status_branch_year_idx" ON "profiles"("status", "branch", "year");
