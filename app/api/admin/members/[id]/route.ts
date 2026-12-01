import { defineRoute, validate, readJson, badRequest, forbidden, notFound, HttpError } from '@/lib/http';
import { requireAdmin, canChangeStatus } from '@/lib/guards';
import { statusChangeSchema } from '@/lib/validations/admin';
import { prisma } from '@/lib/prisma';
import { createAdminSupabaseClient } from '@/lib/supabase/admin';
import { logger } from '@/lib/logger';
import { revalidateTag } from 'next/cache';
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

    const body = await readJson(request, 1024);
    const { status } = validate(statusChangeSchema, body);

    const updated = await prisma.profile.update({
      where: { id: params.id },
      data: {
        status,
        // Removing access also removes admin powers.
        ...(status === 'pending' && { isAdmin: false }),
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

    revalidateTag('members', { expire: 0 });
    revalidateTag('leaderboard', { expire: 0 });

    return {
      id: updated.id,
      name: updated.name,
      email: updated.email,
      member_id: updated.memberId,
      status: updated.status,
    };
  },
  {
    auth: true,
    paramsSchema,
    rateLimitKey: '/api/admin/members/:id',
    rateLimit: { rpm: 30, burst: 10 },
  }
);

export const DELETE = defineRoute<unknown, AdminMemberParams>(
  async ({ params, user, requestId }) => {
    await requireAdmin(user?.id);

    const target = await prisma.profile.findUnique({
      where: { id: params.id },
      select: { id: true, status: true, isOwner: true },
    });

    if (!target) {
      notFound('User not found');
    }

    if (target.isOwner || target.id === user!.id) {
      forbidden('This user cannot be deleted');
    }

    if (target.status !== 'pending') {
      badRequest('Only pending users can be deleted');
    }

    const adminClient = createAdminSupabaseClient();
    if (!adminClient) {
      logger.error('admin_client_missing', { requestId });
      throw new HttpError('service_unavailable', 'Account removal is not configured', 503);
    }
    const { error } = await adminClient.auth.admin.deleteUser(params.id);
    if (error) {
      logger.error('auth_user_delete_failed', { requestId });
      throw new HttpError('service_unavailable', 'Account removal failed', 502);
    }
    await prisma.profile.delete({ where: { id: params.id } });

    return { deleted: true };
  },
  {
    auth: true,
    paramsSchema,
    rateLimitKey: '/api/admin/members/:id',
    rateLimit: { rpm: 30, burst: 10 },
  }
);
