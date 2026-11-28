import { prisma } from '@/lib/prisma';
import { notFound } from '@/lib/http';

export async function getIsAdmin(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  const profile = await prisma.profile.findUnique({
    where: { id: userId },
    select: { isAdmin: true },
  });
  return profile?.isAdmin ?? false;
}

export async function requireAdmin(userId: string | null | undefined): Promise<void> {
  if (!userId) {
    notFound();
  }
  const profile = await prisma.profile.findUnique({
    where: { id: userId },
    select: { isAdmin: true, status: true },
  });
  if (!profile || !profile.isAdmin) {
    notFound();
  }
}
