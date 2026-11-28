import { z } from 'zod';
import { MemberStatus } from '@prisma/client';

export const statusChangeSchema = z
  .object({
    status: z.enum([MemberStatus.member, MemberStatus.probationary, MemberStatus.pending], {
      message: 'Status must be member, probationary or pending',
    }),
  })
  .strict();

export type StatusChangeInput = z.infer<typeof statusChangeSchema>;

export const adminChangeSchema = z
  .object({
    isAdmin: z.boolean({
      message: 'isAdmin must be true or false',
    }),
  })
  .strict();

export type AdminChangeInput = z.infer<typeof adminChangeSchema>;

