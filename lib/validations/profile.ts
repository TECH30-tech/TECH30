import { z } from 'zod';

export const profileSchema = z.object({
  name: z.string().min(2).max(100),
  branch: z.string().min(2).max(50).optional(),
  year: z.number().int().min(1).max(5).optional(),
  role: z.string().min(2).max(50).optional(),
  interests: z.array(z.string()).max(10).optional(),
});

export type ProfileInput = z.infer<typeof profileSchema>;
