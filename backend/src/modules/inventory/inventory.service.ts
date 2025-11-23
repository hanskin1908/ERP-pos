import { Prisma } from '@prisma/client';

import logger from '../../config/logger';
import { prisma } from '../../shared/prisma';
import type {
  CreateProductInput,
  UpdateProductInput,
  CreateWarehouseInput,
  MovementInput,
  ScanPayloadInput
} from './inventory.schema';

export const createProduct = async (input: CreateProductInput) => {
  const product = await prisma.product.create({
    data: {
      sku: input.sku,
      name: input.name,
      description: input.description,
      unitPrice: new Prisma.Decimal(input.unitPrice),
      supplierId: input.supplierId
    }
  });

  logger.info({ productId: product.id }, 'Product created');

  return product;
};

export const updateProduct = async (productId: string, input: UpdateProductInput) => {
  const product = await prisma.product.update({
    where: { id: productId },
    data: {
      ...input,
      unitPrice: input.unitPrice ? new Prisma.Decimal(input.unitPrice) : undefined
    }
  });

  return product;
};

export const listProducts = async () => {
  return prisma.product.findMany({
    include: {
      supplier: {
        select: {
          id: true,
          name: true
        }
      },
      stock: {
        include: {
          warehouse: {
            select: {
              id: true,
              name: true
            }
          }
        }
      }
    },
    orderBy: {
      createdAt: 'desc'
    }
  });
};

export const createWarehouse = async (input: CreateWarehouseInput) => {
  const warehouse = await prisma.warehouse.create({
    data: {
      name: input.name,
      location: input.location
    }
  });

  return warehouse;
};

export const listWarehouses = async () => {
  return prisma.warehouse.findMany({
    include: {
      stock: {
        select: {
          id: true,
          quantity: true,
          product: {
            select: {
              id: true,
              name: true,
              sku: true
            }
          }
        }
      }
    },
    orderBy: {
      name: 'asc'
    }
  });
};

export const recordMovement = async (input: MovementInput) => {
  return prisma.$transaction(async (tx) => {
    const stockRecord = await tx.inventoryStock.findUnique({
      where: {
        productId_warehouseId: {
          productId: input.productId,
          warehouseId: input.warehouseId
        }
      }
    });

    const currentQty = stockRecord?.quantity ?? 0;

    let resultingQuantity = currentQty;
    const delta = input.quantity;

    switch (input.type) {
      case 'INBOUND':
        resultingQuantity += delta;
        break;
      case 'OUTBOUND':
        if (currentQty < delta) {
          const error = new Error('Insufficient stock');
          (error as Error & { status?: number }).status = 409;
          throw error;
        }
        resultingQuantity -= delta;
        break;
      case 'ADJUSTMENT':
        if (typeof input.adjustedQuantity === 'number') {
          resultingQuantity = input.adjustedQuantity;
        } else {
          resultingQuantity = delta;
        }
        break;
      default:
        resultingQuantity = currentQty;
    }

    if (resultingQuantity < 0) {
      const error = new Error('Resulting stock cannot be negative');
      (error as Error & { status?: number }).status = 400;
      throw error;
    }

    await tx.inventoryStock.upsert({
      where: {
        productId_warehouseId: {
          productId: input.productId,
          warehouseId: input.warehouseId
        }
      },
      create: {
        productId: input.productId,
        warehouseId: input.warehouseId,
        quantity: resultingQuantity
      },
      update: {
        quantity: resultingQuantity
      }
    });

    const movement = await tx.inventoryMovement.create({
      data: {
        productId: input.productId,
        warehouseId: input.warehouseId,
        quantity: input.type === 'OUTBOUND' ? -delta : delta,
        type: input.type,
        reason: input.reason,
        referenceId: input.referenceId
      }
    });

    return {
      movement,
      resultingQuantity
    };
  });
};

export const getStockSnapshot = async () => {
  return prisma.inventoryStock.findMany({
    include: {
      product: {
        select: {
          id: true,
          name: true,
          sku: true
        }
      },
      warehouse: {
        select: {
          id: true,
          name: true
        }
      }
    }
  });
};

export const processScan = async (input: ScanPayloadInput) => {
  const product = await prisma.product.findFirst({
    where: {
      OR: [{ sku: input.code }, { id: input.code }]
    },
    include: {
      supplier: {
        select: {
          id: true,
          name: true
        }
      },
      stock: {
        include: {
          warehouse: {
            select: {
              id: true,
              name: true
            }
          }
        }
      }
    }
  });

  if (!product) {
    const error = new Error('Producto no encontrado para el código proporcionado');
    (error as Error & { status?: number }).status = 404;
    throw error;
  }

  let movementResult: Awaited<ReturnType<typeof recordMovement>> | null = null;

  if (input.mode === 'MOVEMENT') {
    if (!input.warehouseId) {
      const error = new Error('warehouseId es obligatorio para registrar movimientos');
      (error as Error & { status?: number }).status = 400;
      throw error;
    }

    if (!input.quantity || input.quantity <= 0) {
      const error = new Error('quantity debe ser un entero positivo');
      (error as Error & { status?: number }).status = 400;
      throw error;
    }

    const movementType = input.movementType ?? 'OUTBOUND';
    const movementPayload: MovementInput = {
      productId: product.id,
      warehouseId: input.warehouseId,
      quantity: input.quantity,
      type: movementType,
      reason: 'Registro desde lector móvil'
    };

    if (movementType === 'ADJUSTMENT') {
      movementPayload.adjustedQuantity = input.quantity;
    }

    movementResult = await recordMovement(movementPayload);
  }

  const productSummary = {
    id: product.id,
    sku: product.sku,
    name: product.name,
    unitPrice: Number(product.unitPrice ?? 0),
    supplier: product.supplier
      ? {
          id: product.supplier.id,
          name: product.supplier.name
        }
      : null,
    stock: product.stock.map((stockItem) => ({
      id: stockItem.id,
      warehouse: stockItem.warehouse,
      quantity: stockItem.quantity
    }))
  };

  return {
    mode: input.mode,
    product: productSummary,
    movement: movementResult
  };
};
