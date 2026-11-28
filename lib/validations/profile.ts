import { z } from 'zod';

export const profileSchema = z.object({
  name: z.string().min(2).max(100),
  branch: z.string().min(2).max(50).optional(),
  year: z.number().int().min(1).max(5).optional(),
  role: z.string().min(2).max(50).optional(),
  interests: z.array(z.string().max(30)).max(10).optional(),
  headline: z.string().max(120).optional(),
  bio: z.string().max(500).optional(),
  links: z.array(z.string().url().max(200)).max(3).optional(),
  custom_sigil: z.array(z.boolean()).length(25).optional(),
});

export type ProfileInput = z.infer<typeof profileSchema>;
