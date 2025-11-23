import { Prisma } from '@prisma/client';

import logger from '../../config/logger';
import { prisma } from '../../shared/prisma';
import type {
  FinanceSummaryInput,
  LedgerEntryInput,
  RecordPaymentInput
} from './finance.schema';

export const recordPayment = async (input: RecordPaymentInput, userId?: string) => {
  return prisma.$transaction(async (tx) => {
    const invoice = await tx.invoice.findUnique({
      where: { id: input.invoiceId },
      include: {
        payments: true
      }
    });

    if (!invoice) {
      const error = new Error('Invoice not found');
      (error as Error & { status?: number }).status = 404;
      throw error;
    }

    const payment = await tx.payment.create({
      data: {
        invoiceId: input.invoiceId,
        amount: new Prisma.Decimal(input.amount),
        method: input.method
      }
    });

    const invoiceWithPayments = await tx.invoice.findUnique({
      where: { id: input.invoiceId },
      include: {
        payments: true,
        salesOrder: {
          include: {
            invoices: {
              include: {
                payments: true
              }
            }
          }
        }
      }
    });

    if (!invoiceWithPayments) {
      const error = new Error('Invoice not found after recording payment');
      (error as Error & { status?: number }).status = 404;
      throw error;
    }

    const totalPaid = invoiceWithPayments.payments.reduce(
      (acc, item) => acc.plus(item.amount),
      new Prisma.Decimal(0)
    );

    const remaining = new Prisma.Decimal(invoiceWithPayments.amount).minus(totalPaid);

    await tx.invoice.update({
      where: { id: input.invoiceId },
      data: {
        status: remaining.lte(0) ? 'PAID' : 'PENDING'
      }
    });

    if (invoiceWithPayments.salesOrder) {
      const allInvoicesPaid = invoiceWithPayments.salesOrder.invoices.every((inv) => {
        const paidForInvoice = inv.payments.reduce(
          (acc, item) => acc.plus(item.amount),
          new Prisma.Decimal(0)
        );
        return paidForInvoice.gte(inv.amount);
      });

      const nextStatus = allInvoicesPaid ? 'FULFILLED' : 'CONFIRMED';
      if (invoiceWithPayments.salesOrder.status !== nextStatus) {
        await tx.salesOrder.update({
          where: { id: invoiceWithPayments.salesOrder.id },
          data: {
            status: nextStatus
          }
        });
      }
    }

    await tx.ledgerEntry.create({
      data: {
        userId,
        reference: invoiceWithPayments.invoiceNumber,
        type: 'DEBIT',
        amount: payment.amount,
        memo: `Payment received for invoice ${invoiceWithPayments.invoiceNumber}`
      }
    });

    logger.info({ paymentId: payment.id }, 'Payment recorded');

    return {
      payment,
      remaining: remaining.toNumber()
    };
  });
};

export const createLedgerEntry = async (input: LedgerEntryInput, userId?: string) => {
  const entry = await prisma.ledgerEntry.create({
    data: {
      userId,
      reference: input.reference,
      type: input.type,
      amount: new Prisma.Decimal(input.amount),
      currency: input.currency,
      memo: input.memo
    }
  });

  return entry;
};

export const listLedgerEntries = async (from?: Date, to?: Date) => {
  return prisma.ledgerEntry.findMany({
    where: {
      postedAt: {
        gte: from,
        lte: to
      }
    },
    orderBy: {
      postedAt: 'desc'
    },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true
        }
      }
    }
  });
};

export const getFinanceSummary = async (input: FinanceSummaryInput) => {
  const [invoiceAgg, paymentAgg] = await Promise.all([
    prisma.invoice.aggregate({
      _sum: {
        amount: true
      },
      where: {
        issueDate: {
          gte: input.from,
          lte: input.to
        }
      }
    }),
    prisma.payment.aggregate({
      _sum: {
        amount: true
      },
      where: {
        receivedAt: {
          gte: input.from,
          lte: input.to
        }
      }
    })
  ]);

  const outstanding = new Prisma.Decimal(invoiceAgg._sum.amount ?? 0).minus(
    new Prisma.Decimal(paymentAgg._sum.amount ?? 0)
  );

  return {
    totalInvoiced: invoiceAgg._sum.amount?.toNumber() ?? 0,
    totalCollected: paymentAgg._sum.amount?.toNumber() ?? 0,
    outstanding: outstanding.toNumber()
  };
};
