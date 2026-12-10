import { prisma } from '@/lib/prisma';
import { notFound } from '@/lib/http';

interface AdminCheck {
  isAdmin: boolean;
  isOwner: boolean;
  status: string;
}

// Owners always count; admins lose their powers while pending.
export const isActiveAdmin = (p: AdminCheck | null | undefined): boolean =>
  !!p && (p.isOwner || (p.isAdmin && p.status !== 'pending'));

// /submissions: full members and active admins. Probationary and pending are out.
export const canSeeSubmissions = (p: AdminCheck | null | undefined): boolean =>
  !!p && (p.status === 'member' || isActiveAdmin(p));

export async function getIsAdmin(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  const profile = await prisma.profile.findUnique({
    where: { id: userId },
    select: { isAdmin: true, isOwner: true, status: true },
  });
  return isActiveAdmin(profile);
}

export async function requireAdmin(userId: string | null | undefined): Promise<void> {
  if (!userId) {
    notFound();
  }
  const profile = await prisma.profile.findUnique({
    where: { id: userId },
    select: { isAdmin: true, isOwner: true, status: true },
  });
  if (!isActiveAdmin(profile)) {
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
