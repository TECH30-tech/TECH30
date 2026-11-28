-- Defence in depth: enable Row Level Security on every table that could be
-- reached through any future data path, including Prisma's migration tracking.
--
-- The browser-facing Supabase Data API is disabled for this project; the app
-- talks to Postgres only through Prisma. Enabling RLS with no policies means
-- anon/service-role access via PostgREST will see nothing even if the Data API
-- were ever turned on.
--
-- IMPORTANT: the Postgres role used by Prisma must be the table owner or must
-- have BYPASSRLS, otherwise these empty RLS policies will block the app itself.

ALTER TABLE "_prisma_migrations" ENABLE ROW LEVEL SECURITY;

ALTER TABLE "profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "communities" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "community_members" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "activity_logs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "leaderboard_scores" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "roadmap_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "user_roadmap_progress" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "applications" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "tickets" ENABLE ROW LEVEL SECURITY;
