import { z } from 'zod';

const purchaseItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive(),
  unitPrice: z.coerce.number().nonnegative()
});

export const createPurchaseOrderSchema = z.object({
  supplierId: z.string().uuid(),
  expectedAt: z.coerce.date().optional(),
  items: z.array(purchaseItemSchema).min(1)
});

export const updatePurchaseOrderStatusSchema = z.object({
  status: z.enum(['DRAFT', 'SENT', 'RECEIVED', 'CANCELLED'])
});

export const receivePurchaseOrderSchema = z.object({
  warehouseId: z.string().uuid(),
  receivedAt: z.coerce.date().optional()
});

export const createSupplierSchema = z.object({
  name: z.string().min(1),
  email: z.string().email().optional(),
  phone: z.string().optional(),
  taxId: z.string().optional(),
  address: z.string().optional()
});

export type CreatePurchaseOrderInput = z.infer<typeof createPurchaseOrderSchema>;
export type UpdatePurchaseOrderStatusInput = z.infer<typeof updatePurchaseOrderStatusSchema>;
export type ReceivePurchaseOrderInput = z.infer<typeof receivePurchaseOrderSchema>;
export type CreateSupplierInput = z.infer<typeof createSupplierSchema>;
