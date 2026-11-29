import { defineRoute, validate, badRequest, forbidden, serverError } from '@/lib/http';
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

    revalidateTag('members', { expire: 0 });
    revalidateTag('leaderboard', { expire: 0 });

    return updated;
  },
  {
    auth: true,
    paramsSchema,
    rateLimit: { rpm: 30, burst: 10, key: 'admin-members' },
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
      badRequest('User not found');
    }

    if (target.isOwner || target.id === user!.id) {
      forbidden('This user cannot be deleted');
    }

    if (target.status !== 'pending') {
      badRequest('Only pending users can be deleted');
    }

    const adminClient = createAdminSupabaseClient();
    if (!adminClient) {
      logger.error('admin_client_missing', { requestId, userId: params.id });
      serverError('Auth admin client is not configured. The user can still sign in.');
    }

    const { error } = await adminClient.auth.admin.deleteUser(params.id);
    if (error) {
      logger.error('auth_user_delete_failed', { requestId, userId: params.id, message: error.message });
      serverError(`Auth delete failed: ${error.message}. Profile was not removed.`);
    }

    await prisma.profile.delete({ where: { id: params.id } });

    return { deleted: true };
  },
  {
    auth: true,
    paramsSchema,
    rateLimit: { rpm: 30, burst: 10, key: 'admin-members' },
  }
);
