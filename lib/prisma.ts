import { PrismaClient } from '@prisma/client';
import { withPoolDefaults } from '@/lib/db-url';

declare global {
  var __prismaClient: PrismaClient | undefined;
}

export const prisma =
  globalThis.__prismaClient ??
  new PrismaClient({
    // Unset at build time; Prisma then reports the missing variable on first use.
    datasourceUrl: process.env.DATABASE_URL && withPoolDefaults(process.env.DATABASE_URL),
    log: process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalThis.__prismaClient = prisma;
}
