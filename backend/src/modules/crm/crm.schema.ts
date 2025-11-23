import { z } from 'zod';

export const createCustomerSchema = z.object({
  name: z.string().min(1),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  taxId: z.string().optional(),
  address: z.string().optional()
});

export const updateCustomerSchema = createCustomerSchema.partial();

export const logInteractionSchema = z.object({
  customerId: z.string().uuid().optional(),
  channel: z.enum(['EMAIL', 'PHONE', 'MEETING', 'NOTE']),
  subject: z.string().min(1),
  notes: z.string().optional(),
  scheduledAt: z.coerce.date().optional()
});

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerInput = z.infer<typeof updateCustomerSchema>;
export type LogInteractionInput = z.infer<typeof logInteractionSchema>;
