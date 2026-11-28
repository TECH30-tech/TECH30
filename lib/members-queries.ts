import { Prisma, MemberStatus } from "@prisma/client";

export const MEMBERS_PAGE_SIZE = 24;

export interface MemberFilters {
  q?: string;
  branch?: string;
  year?: string;
}

export function buildWhere(
  status: MemberStatus,
  filters: MemberFilters
): Prisma.ProfileWhereInput {
  const { q, branch, year } = filters;
  const where: Prisma.ProfileWhereInput = { status };

  if (q?.trim()) {
    where.name = { contains: q.trim(), mode: "insensitive" };
  }
  if (branch) {
    where.branch = { equals: branch, mode: "insensitive" };
  }
  if (year) {
    const y = Number(year);
    if (!Number.isNaN(y)) {
      where.year = y;
    }
  }

  return where;
}

export function paginate(total: number, rawPage: string | undefined, pageSize: number) {
  const requested = rawPage ? Number(rawPage) : 1;
  const currentPage = Number.isNaN(requested) || requested < 1 ? 1 : requested;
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
