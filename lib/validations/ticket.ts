import { z } from 'zod';

export const ticketSchema = z.object({
  title: z.string().trim().min(5).max(200),
  description: z.string().trim().max(2000).optional(),
  community_id: z.string().uuid().optional(),
  priority: z.enum(['low', 'medium', 'high']).default('medium'),
}).strict();

export type TicketInput = z.infer<typeof ticketSchema>;
