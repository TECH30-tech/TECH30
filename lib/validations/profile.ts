import { z } from 'zod';

// Partial-safe: every field is optional. Only the keys present in the request
// are updated, so autosave on one field cannot wipe the rest of the row.
export const profileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  branch: z.string().trim().min(2).max(50).optional().nullable(),
  year: z.number().int().min(1).max(5).optional().nullable(),
  role: z.string().trim().min(2).max(50).optional().nullable(),
  interests: z.array(z.string().trim().max(30)).max(10).optional(),
  headline: z.string().trim().max(120).optional().nullable(),
  bio: z.string().trim().max(500).optional().nullable(),
  links: z
    .array(
      z.string().max(200).url().refine((value) => /^https?:\/\//i.test(value), {
        message: 'Links must use http or https',
      })
    )
    .max(3)
    .optional(),
  custom_sigil: z.array(z.boolean()).length(25).optional(),
});

export type ProfileInput = z.infer<typeof profileSchema>;
