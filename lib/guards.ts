import { prisma } from '@/lib/prisma';
import { notFound } from '@/lib/http';

export async function getIsAdmin(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  const profile = await prisma.profile.findUnique({
    where: { id: userId },
    select: { isAdmin: true, isOwner: true },
  });
  return profile?.isAdmin || profile?.isOwner || false;
}

export async function getIsOwner(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  const profile = await prisma.profile.findUnique({
    where: { id: userId },
    select: { isOwner: true },
  });
  return profile?.isOwner ?? false;
}

export async function requireAdmin(userId: string | null | undefined): Promise<void> {
  if (!userId) {
    notFound();
  }
  const profile = await prisma.profile.findUnique({
    where: { id: userId },
    select: { isAdmin: true, isOwner: true },
  });
  if (!profile || (!profile.isAdmin && !profile.isOwner)) {
    notFound();
  }
}

export async function requireOwner(userId: string | null | undefined): Promise<void> {
  if (!userId) {
    notFound();
  }
  const profile = await prisma.profile.findUnique({
    where: { id: userId },
    select: { isOwner: true },
  });
  if (!profile?.isOwner) {
    notFound();
  }
}

interface StatusTarget {
  id: string;
  isOwner: boolean;
}

export function canChangeStatus(actorId: string, target: StatusTarget): boolean {
  return actorId !== target.id && !target.isOwner;
}
