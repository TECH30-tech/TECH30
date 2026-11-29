import { defineRoute, validate, badRequest } from '@/lib/http';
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

    const body = await request.json();
    const { isAdmin } = validate(adminChangeSchema, body);

    const target = await prisma.profile.findUnique({
      where: { id: params.id },
      select: { isOwner: true },
    });

    if (!target) {
      badRequest('Member not found');
    }

    if (target.isOwner) {
      badRequest('Owner admin status cannot be changed');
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

    return updated;
  },
  {
    auth: true,
    paramsSchema,
    rateLimit: { rpm: 30, burst: 10, key: 'admin-flag' },
  }
);
