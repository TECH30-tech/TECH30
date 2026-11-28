import { z } from 'zod';

export const ticketSchema = z.object({
  title: z.string().min(5).max(200),
  description: z.string().max(2000).optional(),
  community_id: z.string().uuid().optional(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
});

export type TicketInput = z.infer<typeof ticketSchema>;
