import { z } from 'zod';

export const orderItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive(),
  unitPrice: z.coerce.number().nonnegative().optional(),
  discountPct: z.coerce.number().min(0).max(100).optional()
});

export const createSalesOrderSchema = z.object({
  customerId: z.string().uuid(),
  issuedAt: z.coerce.date().optional(),
  dueAt: z.coerce.date().optional(),
  items: z.array(orderItemSchema).min(1)
});

export const updateSalesOrderStatusSchema = z.object({
  status: z.enum(['DRAFT', 'CONFIRMED', 'FULFILLED', 'CANCELLED'])
});

export const createInvoiceSchema = z.object({
  issueDate: z.coerce.date().optional(),
  dueDate: z.coerce.date().optional()
});

export type CreateSalesOrderInput = z.infer<typeof createSalesOrderSchema>;
export type UpdateSalesOrderStatusInput = z.infer<typeof updateSalesOrderStatusSchema>;
export type CreateInvoiceInput = z.infer<typeof createInvoiceSchema>;
