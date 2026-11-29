import { prisma } from '@/lib/prisma';
import { defineRoute } from '@/lib/http';

export const dynamic = 'force-dynamic';

export const GET = defineRoute(
  async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { status: 'ok' };
  },
  { rateLimit: { rpm: 60, burst: 20 } }
);
