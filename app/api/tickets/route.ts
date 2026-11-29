import { prisma } from '@/lib/prisma';
import { defineRoute, validate, readJson, forbidden, badRequest } from '@/lib/http';
import { ticketSchema } from '@/lib/validations/ticket';
import type { Ticket } from '@/types/ticket';

function serialize(t: Awaited<ReturnType<typeof prisma.ticket.findFirst>>): Ticket {
  if (!t) throw new Error('Cannot serialize null ticket');
  return {
    id: t.id,
    user_id: t.userId,
    community_id: t.communityId,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    created_at: t.createdAt.toISOString(),
    updated_at: t.updatedAt.toISOString(),
  };
}

export const GET = defineRoute(
  async ({ user }) => {
    const tickets = await prisma.ticket.findMany({
      where: { userId: user!.id },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return tickets.map(serialize);
  },
  { auth: true }
);

export const POST = defineRoute(
  async ({ user, request }) => {
    const profile = await prisma.profile.findUnique({
      where: { id: user!.id },
      select: { status: true },
    });
    if (!profile || profile.status === 'pending') forbidden('Membership access is required');
    const body = await readJson(request);
    const input = validate(ticketSchema, body);

    if (input.community_id) {
      const community = await prisma.community.findFirst({
        where: { id: input.community_id, isActive: true },
        select: { id: true },
      });
      if (!community) badRequest('Community is unavailable');
    }

    const created = await prisma.ticket.create({
      data: {
        userId: user!.id,
        title: input.title,
        description: input.description ?? null,
        communityId: input.community_id ?? null,
        priority: input.priority,
      },
    });

    return serialize(created);
  },
  { auth: true, rateLimit: { rpm: 10 } }
);
