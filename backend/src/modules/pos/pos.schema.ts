import { z } from 'zod';

export const createTerminalSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, 'El codigo del terminal es obligatorio')
    .max(32, 'El codigo no puede superar 32 caracteres'),
  label: z
    .string()
    .trim()
    .max(64, 'La etiqueta no puede superar 64 caracteres')
    .optional(),
  warehouseId: z.string().uuid().optional(),
  isPrimary: z.boolean().optional()
});

export const updateTerminalSchema = createTerminalSchema.partial();

export const openSessionSchema = z.object({
  terminalId: z.string().uuid('terminalId debe ser un UUID valido'),
  openingFloat: z
    .coerce.number()
    .min(0, 'openingFloat no puede ser negativo')
    .max(1_000_000, 'openingFloat supera el umbral permitido (1M)')
    .optional(),
  note: z.string().trim().max(200).optional()
});

const cashMovementSchema = z.object({
  type: z.enum(['IN', 'OUT']),
  amount: z.coerce.number().min(0.01, 'amount debe ser mayor a 0'),
  note: z.string().trim().max(120).optional()
});

export const closeSessionSchema = z.object({
  closingFloat: z.coerce.number().min(0, 'closingFloat no puede ser negativo').optional(),
  cashInAdjustments: z.coerce.number().min(0).optional(),
  cashOutAdjustments: z.coerce.number().min(0).optional(),
  tolerance: z.coerce.number().min(0).optional(),
  note: z.string().trim().max(200).optional(),
  cashMovements: z.array(cashMovementSchema).optional()
});

export const listSessionsQuerySchema = z
  .object({
    terminalId: z.string().uuid().optional(),
    status: z.enum(['OPEN', 'CLOSED', 'FORCE_CLOSED']).optional(),
    onlyOpen: z
      .union([z.literal('true'), z.literal('false')])
      .optional()
      .transform((value) => (value ? value === 'true' : undefined)),
    userId: z.string().uuid().optional(),
    from: z.coerce.date().optional(),
    to: z.coerce.date().optional()
  })
  .optional();

export const forceCloseSessionSchema = closeSessionSchema.extend({
  reason: z.string().trim().min(5, 'reason debe tener al menos 5 caracteres').max(200)
});

export const reopenSessionSchema = z.object({
  note: z.string().trim().max(200).optional()
});

const saleItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive(),
  unitPrice: z.coerce.number().nonnegative().optional(),
  discountAmount: z.coerce.number().min(0).optional()
});

const paymentSchema = z.object({
  method: z.enum(['CASH', 'TRANSFER', 'CARD']),
  amount: z.coerce.number().positive(),
  tipAmount: z.coerce.number().min(0).optional(),
  currencyCode: z
    .string()
    .trim()
    .min(2)
    .max(3)
    .optional(),
  exchangeRate: z.coerce.number().positive().optional(),
  reference: z.string().trim().max(64).optional()
});

const preSaleItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive(),
  unitPrice: z.coerce.number().nonnegative().optional(),
  discountPct: z.coerce.number().min(0).max(100).optional()
});

export const createSaleSchema = z.object({
  sessionId: z.string().uuid(),
  customerId: z.string().uuid().optional(),
  salesOrderId: z.string().uuid().optional(),
  createSalesOrder: z.boolean().optional(),
  draftId: z.string().uuid().optional(),
  taxRatePct: z.coerce.number().min(0).max(100).optional(),
  taxAmount: z.coerce.number().min(0).optional(),
  manualReceiptNumber: z
    .string()
    .trim()
    .max(32, 'El recibo manual no puede superar 32 caracteres')
    .optional(),
  occurredAt: z.coerce.date().optional(),
  items: z.array(saleItemSchema).min(1),
  payments: z.array(paymentSchema).min(1)
});

export const createPreSaleSchema = z.object({
  customerId: z.string().uuid().optional(),
  items: z.array(preSaleItemSchema).min(1)
});

export const listSalesQuerySchema = z
  .object({
    sessionId: z.string().uuid().optional(),
    terminalId: z.string().uuid().optional(),
    customerId: z.string().uuid().optional(),
    receiptNumber: z
      .string()
      .trim()
      .min(3)
      .max(64)
      .optional(),
    limit: z.coerce.number().int().positive().max(200).optional()
  })
  .optional();

export const listPreSalesQuerySchema = z
  .object({
    limit: z.coerce.number().int().positive().max(200).optional()
  })
  .optional();

const returnItemSchema = z.object({
  saleItemId: z.string().uuid(),
  quantity: z.number().int().positive()
});

export const createReturnSchema = z.object({
  sessionId: z.string().uuid(),
  saleId: z.string().uuid(),
  refundMethod: z.enum(['CASH', 'TRANSFER', 'CARD']),
  refundAmount: z.coerce.number().min(0).optional(),
  note: z.string().trim().max(200).optional(),
  reference: z.string().trim().max(64).optional(),
  items: z.array(returnItemSchema).min(1)
});

export const listReturnsQuerySchema = z
  .object({
    sessionId: z.string().uuid().optional(),
    saleId: z.string().uuid().optional(),
    limit: z.coerce.number().int().positive().max(200).optional()
  })
  .optional();

const draftItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().positive(),
  unitPrice: z.coerce.number().nonnegative().optional(),
  discountAmount: z.coerce.number().min(0).optional()
});

export const createDraftSchema = z.object({
  code: z
    .string()
    .trim()
    .max(32, 'El codigo no puede superar 32 caracteres')
    .optional(),
  customerId: z.string().uuid().optional(),
  items: z.array(draftItemSchema).min(1)
});

export const listDraftsQuerySchema = z
  .object({
    status: z.enum(['PENDING', 'CONVERTED', 'CANCELLED']).optional()
  })
  .optional();

export const cancelDraftSchema = z.object({
  id: z.string().uuid('draftId debe ser un UUID valido')
});

export type CreateTerminalInput = z.infer<typeof createTerminalSchema>;
export type UpdateTerminalInput = z.infer<typeof updateTerminalSchema>;
export type OpenSessionInput = z.infer<typeof openSessionSchema>;
export type CloseSessionInput = z.infer<typeof closeSessionSchema>;
export type CreateSaleInput = z.infer<typeof createSaleSchema>;
export type ListSessionsQuery = z.infer<typeof listSessionsQuerySchema>;
export type ListSalesQuery = z.infer<typeof listSalesQuerySchema>;
export type CreateDraftInput = z.infer<typeof createDraftSchema>;
export type ListDraftsQuery = z.infer<typeof listDraftsQuerySchema>;
export type CreatePreSaleInput = z.infer<typeof createPreSaleSchema>;
export type ListPreSalesQuery = z.infer<typeof listPreSalesQuerySchema>;
export type ForceCloseSessionInput = z.infer<typeof forceCloseSessionSchema>;
export type ReopenSessionInput = z.infer<typeof reopenSessionSchema>;
export type CreateReturnInput = z.infer<typeof createReturnSchema>;
export type ListReturnsQuery = z.infer<typeof listReturnsQuerySchema>;
