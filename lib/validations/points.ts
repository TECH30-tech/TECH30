import { z } from 'zod';

export const pointsAwardSchema = z.object({
  points: z
    .number({ message: 'Points must be a number' })
    .int('Points must be a whole number')
    .min(-100, 'Points cannot be below -100')
    .max(100, 'Points cannot exceed 100')
    .refine((n) => n !== 0, 'Points cannot be zero'),
  reason: z
    .string({ message: 'Reason is required' })
    .trim()
    .min(1, 'Reason is required')
    .max(120, 'Reason must be 120 characters or less'),
});

export type PointsAwardInput = z.infer<typeof pointsAwardSchema>;
