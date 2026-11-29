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
