-- Manual database migration for TECH30 rebrand (community slug & display name).
-- IMPORTANT: Run this script BEFORE deploying the rebrand code that queries
-- or seeds 'tech30-games'. Do NOT convert into an auto-applied Prisma migration.
-- Idempotent: safe to run multiple times.

UPDATE communities
SET slug = 'tech30-games',
    name = 'TECH30 Games'
WHERE slug = 'socializ-games';
