import { Prisma } from '@prisma/client';

import logger from '../../config/logger';
import { prisma } from '../../shared/prisma';
import type {
  CreateInvoiceInput,
  CreateSalesOrderInput,
  UpdateSalesOrderStatusInput
} from './sales.schema';

const generateOrderNumber = () => `SO-${Date.now()}`;
const generateInvoiceNumber = () => `INV-${Date.now()}`;

export const createSalesOrder = async (input: CreateSalesOrderInput, ownerId?: string) => {
  return prisma.$transaction(async (tx) => {
    const productIds = input.items.map((item) => item.productId);

    const products = await tx.product.findMany({
      where: {
        id: {
          in: productIds
        }
      },
      select: {
        id: true,
        unitPrice: true
      }
    });

    const productMap = new Map(products.map((product) => [product.id, product]));

    let total = new Prisma.Decimal(0);

    const orderItems = input.items.map((item) => {
      const product = productMap.get(item.productId);
      if (!product && item.unitPrice === undefined) {
        const error = new Error(`Missing unit price for product ${item.productId}`);
        (error as Error & { status?: number }).status = 400;
        throw error;
      }

      const unitPriceDecimal = new Prisma.Decimal(
        item.unitPrice ?? product?.unitPrice ?? 0
      );
      const discountPct = new Prisma.Decimal(item.discountPct ?? 0);
      const quantityDecimal = new Prisma.Decimal(item.quantity);

      const discountFactor = new Prisma.Decimal(1).minus(discountPct.dividedBy(100));
      const lineTotal = unitPriceDecimal.mul(quantityDecimal).mul(discountFactor);
      total = total.plus(lineTotal);

      return {
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: unitPriceDecimal,
        discountPct
      };
    });

    const order = await tx.salesOrder.create({
      data: {
        orderNumber: generateOrderNumber(),
        customerId: input.customerId,
        ownerId,
        issuedAt: input.issuedAt,
        dueAt: input.dueAt,
        totalAmount: total,
        items: {
          createMany: {
            data: orderItems
          }
        }
      },
      include: {
        items: true
      }
    });

    logger.info({ orderId: order.id }, 'Sales order created');

    return order;
  });
};

export const listSalesOrders = async () => {
  return prisma.salesOrder.findMany({
    include: {
      customer: true,
      items: {
        include: {
          product: true
        }
      },
      invoices: {
        include: {
          payments: true
        }
      }
    },
    orderBy: {
      createdAt: 'desc'
    }
  });
};

export const updateSalesOrderStatus = async (
  orderId: string,
  input: UpdateSalesOrderStatusInput
) => {
  const order = await prisma.salesOrder.update({
    where: { id: orderId },
    data: {
      status: input.status
    }
  });

  return order;
};

export const createInvoiceForOrder = async (
  orderId: string,
  input: CreateInvoiceInput,
  userId?: string
) => {
  return prisma.$transaction(async (tx) => {
    const order = await tx.salesOrder.findUnique({
      where: { id: orderId }
    });

    if (!order) {
      const error = new Error('Sales order not found');
      (error as Error & { status?: number }).status = 404;
      throw error;
    }

    const invoice = await tx.invoice.create({
      data: {
        salesOrderId: orderId,
        invoiceNumber: generateInvoiceNumber(),
        issueDate: input.issueDate ?? new Date(),
        dueDate: input.dueDate,
        amount: order.totalAmount
      }
    });

    logger.info({ invoiceId: invoice.id, orderId }, 'Invoice created');

    // Track a ledger entry to tie finance with invoicing
    await tx.ledgerEntry.create({
      data: {
        userId,
        reference: invoice.invoiceNumber,
        type: 'CREDIT',
        amount: order.totalAmount,
        memo: `Invoice issued for order ${order.orderNumber}`
      }
    });

    return invoice;
  });
};

export const listInvoices = async () => {
  return prisma.invoice.findMany({
    include: {
      salesOrder: {
        include: {
          customer: true
        }
      },
      payments: true
    },
    orderBy: {
      issueDate: 'desc'
    }
  });
};
