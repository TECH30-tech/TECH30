import { Prisma, MemberStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { unstable_cache } from "next/cache";

export const MEMBERS_PAGE_SIZE = 24;

export interface MemberFilters {
  q?: string;
  branch?: string;
  year?: string;
}

export interface MemberListRow {
  name: string | null;
  email: string;
  headline: string | null;
  role: string | null;
  branch: string | null;
  year: number | null;
  memberId: string | null;
  avatarUrl: string | null;
  customSigil: boolean[];
  status: MemberStatus;
}

const APPROVED_STATUSES: MemberStatus[] = [MemberStatus.member, MemberStatus.probationary];

export function buildWhere(
  status: MemberStatus,
  filters: MemberFilters
): Prisma.ProfileWhereInput {
  const { q, branch, year } = filters;
  const where: Prisma.ProfileWhereInput = { status };

  const query = typeof q === "string" ? q.trim().slice(0, 100) : "";
  const branchFilter = typeof branch === "string" ? branch.trim().slice(0, 50) : "";
  if (query) {
    where.name = { contains: query, mode: "insensitive" };
  }
  if (branchFilter) {
    where.branch = { equals: branchFilter, mode: "insensitive" };
  }
  if (typeof year === "string" && /^[1-5]$/.test(year)) {
    const y = Number(year);
    if (Number.isInteger(y)) {
      where.year = y;
    }
  }

  return where;
}

export function paginate(total: number, rawPage: string | undefined, pageSize: number) {
  const requested = typeof rawPage === "string" ? Number(rawPage) : 1;
  const currentPage = !Number.isSafeInteger(requested) || requested < 1 ? 1 : requested;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const clampedPage = Math.min(currentPage, totalPages);
  const skip = (clampedPage - 1) * pageSize;

  return {
    currentPage: clampedPage,
    totalPages,
    skip,
    take: pageSize,
    hasPrev: clampedPage > 1,
    hasNext: clampedPage < totalPages,
  };
}

const listSelect = {
  name: true,
  email: true,
  headline: true,
  role: true,
  branch: true,
  year: true,
  memberId: true,
  avatarUrl: true,
  customSigil: true,
  status: true,
} as const;

export interface MemberListPage {
  branches: string[];
  years: number[];
  membersCount: number;
  probationaryCount: number;
  members: MemberListRow[];
  probationary: MemberListRow[];
}

async function getFilterOptionsRaw(): Promise<{ branches: string[]; years: number[] }> {
  const [branchRows, yearRows] = await Promise.all([
    prisma.profile.findMany({
      where: { status: { in: APPROVED_STATUSES } },
      select: { branch: true },
      distinct: ["branch"],
    }),
    prisma.profile.findMany({
      where: { status: { in: APPROVED_STATUSES } },
      select: { year: true },
      distinct: ["year"],
    }),
  ]);

  const branches = branchRows
    .map((r) => r.branch)
    .filter((b): b is string => Boolean(b))
    .sort();
  const years = yearRows
    .map((r) => r.year)
    .filter((y): y is number => y != null)
    .sort((a, b) => a - b);

  return { branches, years };
}

export const getFilterOptions = unstable_cache(getFilterOptionsRaw, ["members-filter-options"], {
  revalidate: 60,
  tags: ["members"],
});

async function getMembersBasePageRaw(): Promise<MemberListPage> {
  const { branches, years } = await getFilterOptions();

  const [membersCount, probationaryCount, members, probationary] = await Promise.all([
    prisma.profile.count({ where: buildWhere(MemberStatus.member, {}) }),
    prisma.profile.count({ where: buildWhere(MemberStatus.probationary, {}) }),
    prisma.profile.findMany({
      where: buildWhere(MemberStatus.member, {}),
      select: listSelect,
      orderBy: { name: "asc" },
      take: MEMBERS_PAGE_SIZE,
    }),
    prisma.profile.findMany({
      where: buildWhere(MemberStatus.probationary, {}),
      select: listSelect,
      orderBy: { name: "asc" },
      take: MEMBERS_PAGE_SIZE,
    }),
  ]);

  return {
    branches,
    years,
    membersCount,
    probationaryCount,
    members,
    probationary,
  };
}

export const getMembersBasePage = unstable_cache(getMembersBasePageRaw, ["members-base-page"], {
  revalidate: 60,
  tags: ["members"],
});
