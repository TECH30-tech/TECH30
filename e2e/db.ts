// Direct database access for test setup and assertions. Never used by the app.
import { Prisma, PrismaClient } from "@prisma/client";
import { assertLocalEnv } from "./env";

let client: PrismaClient | undefined;

/** The local database, only after the same check global setup runs. */
export function db(): PrismaClient {
  if (!client) {
    assertLocalEnv(process.env);
    client = new PrismaClient({ datasourceUrl: process.env.DATABASE_URL });
  }
  return client;
}

// --- read, for assertions ---

export const getProfile = (id: string) => db().profile.findUnique({ where: { id } });

/** One of the saved users, by name: member, admin, owner, … */
export const getSavedProfile = (name: string) => db().profile.findUniqueOrThrow({ where: { email: `${name}@e2e.test` } });

export const getSubmission = (userId: string, cycle = 1) =>
  db().submission.findUnique({ where: { userId_cycle: { userId, cycle } } });

export const countRows = async () => ({
  tickets: await db().ticket.count(),
  communities: await db().community.count(),
  communityMembers: await db().communityMember.count(),
  activityLogs: await db().activityLog.count(),
  submissions: await db().submission.count(),
});

// --- profiles ---

/** Status, admin and owner flags, blank branch/year/role, year 5, old cohort, resume link: any column. */
export const updateProfile = (id: string, data: Prisma.ProfileUpdateInput) =>
  db().profile.update({ where: { id }, data });

/** Removes the profile row only: the auth user and its session stay. */
export const deleteProfileRow = (id: string) => db().profile.delete({ where: { id } });

/** Fills in members that look like real ones. Returns their IDs. */
export async function addMembers(count: number, status: "member" | "probationary" = "member") {
  const tag = crypto.randomUUID().slice(0, 8);
  const data = Array.from({ length: count }, (_, i) => {
    const id = crypto.randomUUID();
    return {
      id,
      email: `bulk-${tag}-${i}@e2e.test`,
      name: `Bulk ${tag} ${String(i).padStart(3, "0")}`,
      branch: "CSE",
      year: 2,
      role: "Developer",
      cohort: new Date().getFullYear(),
      memberId: `T30-${tag.slice(0, 4).toUpperCase()}-${String(1000 + i)}`,
      status,
    };
  });
  await db().profile.createMany({ data });
  return data.map((row) => row.id);
}

// --- apply cycle ---

const DAY = 24 * 60 * 60 * 1000;

/** The only cycle row. Replaces whatever is there. */
async function setCycle(deadline: Date | null, cycle = 1) {
  await db().applyConfig.deleteMany();
  if (deadline) await db().applyConfig.create({ data: { cycle, deadline } });
}
export const openCycle = (cycle = 1) => setCycle(new Date(Date.now() + 30 * DAY), cycle);
export const closeCycle = (cycle = 1) => setCycle(new Date(Date.now() - 60 * 1000), cycle);
export const removeCycle = () => setCycle(null);
/** What global setup starts with: cycle 1, deadline 30 days ahead. */
export const restoreCycle = openCycle;

export const deleteSubmission = (userId: string) => db().submission.deleteMany({ where: { userId } });

// --- points ---

export const addPoints = (userId: string, points: number, createdAt = new Date()) =>
  db().activityLog.create({
    data: { userId, action: "points_awarded", points, createdAt, metadata: { reason: "e2e", awardedBy: userId } },
  });

export const deleteAllPoints = async () => {
  await db().activityLog.deleteMany();
  await db().leaderboardScore.deleteMany();
};

// --- communities ---

export const addCommunity = (name: string, isActive = true) =>
  db().community.create({ data: { name, slug: `${name.toLowerCase().replace(/\W+/g, "-")}-${crypto.randomUUID().slice(0, 6)}`, isActive } });

export const addCommunityMember = (userId: string, communityId: string) =>
  db().communityMember.create({ data: { userId, communityId } });

export const addCommunityScore = (userId: string, communityId: string, totalPoints: number) =>
  db().leaderboardScore.create({ data: { userId, communityId, totalPoints } });

export const disconnect = async () => {
  await client?.$disconnect();
  client = undefined;
};

/** Whether the Supabase auth account still exists. */
export async function authUserExists(id: string) {
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
  }).auth.admin;
  return !(await admin.getUserById(id)).error;
}
