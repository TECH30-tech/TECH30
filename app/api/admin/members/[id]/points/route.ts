import { defineRoute, validate, readJson, badRequest, forbidden, notFound } from '@/lib/http';
import { requireAdmin } from '@/lib/guards';
import { pointsAwardSchema } from '@/lib/validations/points';
import { prisma } from '@/lib/prisma';
import { z } from 'zod';
import { revalidatePath, revalidateTag } from 'next/cache';

interface PointsParams {
  id: string;
}

const paramsSchema = z.object({
  id: z.string().uuid(),
});

export const POST = defineRoute<unknown, PointsParams>(
  async ({ request, params, user }) => {
    await requireAdmin(user?.id);

    const target = await prisma.profile.findUnique({
      where: { id: params.id },
      select: { id: true, status: true },
    });

    if (!target) {
      notFound('Target user not found');
    }

    if (target.status === 'pending') {
      badRequest('Cannot award points to a pending user');
    }

    if (user!.id === target.id) {
      forbidden('You cannot award points to yourself');
    }

    const body = await readJson(request, 2048);
    const { points, reason } = validate(pointsAwardSchema, body);

    await prisma.activityLog.create({
      data: {
        userId: target.id,
        action: 'points_awarded',
        points,
        metadata: {
          reason,
          awardedBy: user!.id,
        },
      },
    });

    revalidatePath('/leaderboard');
    revalidateTag('leaderboard', { expire: 0 });

    return { success: true };
  },
  {
    auth: true,
    paramsSchema,
    rateLimitKey: '/api/admin/members/:id/points',
    rateLimit: { rpm: 30, burst: 10 },
  }
);
