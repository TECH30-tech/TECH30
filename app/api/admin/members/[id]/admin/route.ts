import { defineRoute, validate, readJson, badRequest, notFound } from '@/lib/http';
import { requireOwner } from '@/lib/guards';
import { adminChangeSchema } from '@/lib/validations/admin';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';

interface AdminMemberParams {
  id: string;
}

const paramsSchema = z.object({
  id: z.string().uuid(),
});

export const PATCH = defineRoute<unknown, AdminMemberParams>(
  async ({ request, params, user }) => {
    await requireOwner(user?.id);

    if (params.id === user!.id) {
      badRequest('You cannot change your own admin status');
    }

    const body = await readJson(request, 1024);
    const { isAdmin } = validate(adminChangeSchema, body);

    const target = await prisma.profile.findUnique({
      where: { id: params.id },
      select: { isOwner: true, status: true },
    });

    if (!target) {
      notFound('Member not found');
    }

    if (target.isOwner) {
      badRequest('Owner admin status cannot be changed');
    }

    // Revoking stays allowed, so a pending user's stale flag can be cleared.
    if (isAdmin && target.status === 'pending') {
      badRequest('Cannot grant admin to a pending user');
    }

    const updated = await prisma.profile.update({
      where: { id: params.id },
      data: { isAdmin },
      select: {
        id: true,
        name: true,
        email: true,
        memberId: true,
        status: true,
        isAdmin: true,
        isOwner: true,
      },
    });

    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      member_id: updated.memberId,
      status: updated.status,
      is_admin: updated.isAdmin,
      is_owner: updated.isOwner,
    };
  },
  {
    auth: true,
    paramsSchema,
    rateLimitKey: '/api/admin/members/:id/admin',
    rateLimit: { rpm: 30, burst: 10 },
  }
);
