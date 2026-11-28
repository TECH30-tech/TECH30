import { defineRoute, validate, badRequest } from '@/lib/http';
import { requireAdmin, canChangeStatus } from '@/lib/guards';
import { statusChangeSchema } from '@/lib/validations/admin';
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
    await requireAdmin(user?.id);

    const target = await prisma.profile.findUnique({
      where: { id: params.id },
      select: { id: true, isOwner: true },
    });

    if (!target || !canChangeStatus(user!.id, target)) {
      badRequest('This status cannot be changed');
    }

    const body = await request.json();
    const { status } = validate(statusChangeSchema, body);

    const updated = await prisma.profile.update({
      where: { id: params.id },
      data: {
        status,
        statusChangedAt: new Date(),
        statusChangedBy: user!.id,
      },
      select: {
        id: true,
        name: true,
        email: true,
        memberId: true,
        status: true,
      },
    });

    return updated;
  },
  {
    auth: true,
    paramsSchema,
    rateLimit: { rpm: 30, burst: 10 },
  }
);
