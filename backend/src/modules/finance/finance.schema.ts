import { z } from 'zod';

export const recordPaymentSchema = z.object({
  invoiceId: z.string().uuid(),
  amount: z.coerce.number().positive(),
  method: z.enum(['CASH', 'TRANSFER', 'CARD'])
});

export const ledgerEntrySchema = z.object({
  reference: z.string().optional(),
  type: z.enum(['CREDIT', 'DEBIT']),
  amount: z.coerce.number().positive(),
  currency: z.string().min(3).max(3).default('USD'),
  memo: z.string().optional()
});

export const financeSummarySchema = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional()
});

export type RecordPaymentInput = z.infer<typeof recordPaymentSchema>;
export type LedgerEntryInput = z.infer<typeof ledgerEntrySchema>;
export type FinanceSummaryInput = z.infer<typeof financeSummarySchema>;
