import { Prisma } from '@prisma/client';

import logger from '../../config/logger';
import { prisma } from '../../shared/prisma';
import { recordMovement } from '../inventory/inventory.service';
import type {
  CreatePurchaseOrderInput,
  CreateSupplierInput,
  ReceivePurchaseOrderInput,
  UpdatePurchaseOrderStatusInput
} from './procurement.schema';

const generatePurchaseOrderNumber = () => `PO-${Date.now()}`;

export const createPurchaseOrder = async (
  input: CreatePurchaseOrderInput,
  ownerId?: string
) => {
  return prisma.$transaction(async (tx) => {
    let total = new Prisma.Decimal(0);

    const items = input.items.map((item) => {
      const price = new Prisma.Decimal(item.unitPrice);
      const quantity = new Prisma.Decimal(item.quantity);
      total = total.plus(price.mul(quantity));

      return {
        productId: item.productId,
        quantity: item.quantity,
        unitPrice: price
      };
    });

    const order = await tx.purchaseOrder.create({
      data: {
        orderNumber: generatePurchaseOrderNumber(),
        supplierId: input.supplierId,
        expectedAt: input.expectedAt,
        ownerId,
        totalAmount: total,
        items: {
          createMany: {
            data: items
          }
        }
      },
      include: {
        items: true
      }
    });

    logger.info({ purchaseOrderId: order.id }, 'Purchase order created');

    await tx.ledgerEntry.create({
      data: {
        userId: ownerId,
        reference: order.orderNumber,
        type: 'DEBIT',
        amount: total,
        memo: `Purchase order created (${order.orderNumber})`
      }
    });

    return order;
  });
};

export const listPurchaseOrders = async () => {
  return prisma.purchaseOrder.findMany({
    include: {
      supplier: true,
      items: {
        include: {
          product: true
        }
      }
    },
    orderBy: {
      createdAt: 'desc'
    }
  });
};

export const updatePurchaseOrderStatus = async (
  orderId: string,
  input: UpdatePurchaseOrderStatusInput
) => {
  const order = await prisma.purchaseOrder.update({
    where: { id: orderId },
    data: {
      status: input.status
    }
  });

  return order;
};

export const receivePurchaseOrder = async (
  orderId: string,
  input: ReceivePurchaseOrderInput,
  userId?: string
) => {
  return prisma.$transaction(async (tx) => {
    const order = await tx.purchaseOrder.findUnique({
      where: { id: orderId },
      include: {
        items: true
      }
    });

    if (!order) {
      const error = new Error('Purchase order not found');
      (error as Error & { status?: number }).status = 404;
      throw error;
    }

    if (order.status === 'RECEIVED') {
      const error = new Error('Purchase order already received');
      (error as Error & { status?: number }).status = 409;
      throw error;
    }

    for (const item of order.items) {
      await recordMovement({
        productId: item.productId,
        warehouseId: input.warehouseId,
        quantity: item.quantity,
        type: 'INBOUND',
        reason: `Purchase order ${order.orderNumber}`,
        referenceId: order.id
      });
    }

    const updated = await tx.purchaseOrder.update({
      where: { id: orderId },
      data: {
        status: 'RECEIVED',
        expectedAt: input.receivedAt ?? order.expectedAt
      }
    });

    await tx.ledgerEntry.create({
      data: {
        userId,
        reference: order.orderNumber,
        type: 'DEBIT',
        amount: order.totalAmount,
        memo: `Purchase order received (${order.orderNumber})`
      }
    });

    return updated;
  });
};

export const listSuppliers = async () => {
  return prisma.supplier.findMany({
    orderBy: {
      name: 'asc'
    }
  });
};

export const createSupplier = async (input: CreateSupplierInput) => {
  const supplier = await prisma.supplier.create({
    data: {
      name: input.name,
      email: input.email,
      phone: input.phone,
      taxId: input.taxId,
      address: input.address
    }
  });

  logger.info({ supplierId: supplier.id }, 'Supplier created');

  return supplier;
};
