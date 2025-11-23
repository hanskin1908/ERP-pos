import { z } from 'zod';

export const createProductSchema = z.object({
  sku: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  unitPrice: z.coerce.number().nonnegative(),
  supplierId: z.string().uuid().optional()
});

export const updateProductSchema = createProductSchema.partial().extend({
  unitPrice: z.coerce.number().nonnegative().optional()
});

export const createWarehouseSchema = z.object({
  name: z.string().min(1),
  location: z.string().optional()
});

export const movementSchema = z.object({
  productId: z.string().uuid(),
  warehouseId: z.string().uuid(),
  quantity: z.number().int().positive(),
  type: z.enum(['INBOUND', 'OUTBOUND', 'ADJUSTMENT']),
  reason: z.string().optional(),
  referenceId: z.string().optional(),
  adjustedQuantity: z.number().int().nonnegative().optional()
});

export const scanPayloadSchema = z.object({
  code: z.string().min(1),
  mode: z.enum(['LOOKUP', 'MOVEMENT']).default('LOOKUP'),
  warehouseId: z.string().uuid().optional(),
  quantity: z.number().int().positive().optional(),
  movementType: z.enum(['INBOUND', 'OUTBOUND', 'ADJUSTMENT']).optional()
});

export type CreateProductInput = z.infer<typeof createProductSchema>;
export type UpdateProductInput = z.infer<typeof updateProductSchema>;
export type CreateWarehouseInput = z.infer<typeof createWarehouseSchema>;
export type MovementInput = z.infer<typeof movementSchema>;
export type ScanPayloadInput = z.infer<typeof scanPayloadSchema>;
