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
