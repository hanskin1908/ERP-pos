import { prisma } from '../../shared/prisma';
import { getFinanceSummary } from '../finance/finance.service';
import type { RangeInput } from './reporting.schema';

export const getDashboardMetrics = async (range: RangeInput) => {
  const [customerCount, supplierCount, openSalesOrders, financeSummary, stockRecords] =
    await Promise.all([
      prisma.customer.count(),
      prisma.supplier.count(),
      prisma.salesOrder.count({
        where: {
          status: {
            in: ['DRAFT', 'CONFIRMED']
          }
        }
      }),
      getFinanceSummary(range),
      prisma.inventoryStock.findMany({
        include: {
          product: true
        }
      })
    ]);

  const inventoryValue = stockRecords.reduce((acc, record) => {
    const unitPrice = record.product.unitPrice.toNumber();
    return acc + record.quantity * unitPrice;
  }, 0);

  const topProductsRaw = await prisma.salesOrderItem.groupBy({
    by: ['productId'],
    _sum: {
      quantity: true
    },
    orderBy: {
      _sum: {
        quantity: 'desc'
      }
    },
    take: 5
  });

  const productIds = topProductsRaw.map((item) => item.productId);
  const products = await prisma.product.findMany({
    where: {
      id: {
        in: productIds
      }
    },
    select: {
      id: true,
      name: true,
      sku: true
    }
  });
  const productMap = new Map(products.map((product) => [product.id, product]));

  const topProducts = topProductsRaw.map((item) => ({
    product: productMap.get(item.productId),
    quantity: item._sum.quantity ?? 0
  }));

  return {
    customers: customerCount,
    suppliers: supplierCount,
    openSalesOrders,
    finance: financeSummary,
    inventoryValue,
    topProducts
  };
};

export const salesVsPurchases = async (range: RangeInput) => {
  const [sales, purchases] = await Promise.all([
    prisma.salesOrder.aggregate({
      _sum: { totalAmount: true },
      where: {
        issuedAt: {
          gte: range.from,
          lte: range.to
        }
      }
    }),
    prisma.purchaseOrder.aggregate({
      _sum: { totalAmount: true },
      where: {
        expectedAt: {
          gte: range.from,
          lte: range.to
        }
      }
    })
  ]);

  return {
    sales: sales._sum.totalAmount?.toNumber() ?? 0,
    purchases: purchases._sum.totalAmount?.toNumber() ?? 0
  };
};

export const customerLifetimeValue = async (customerId: string) => {
  const result = await prisma.salesOrder.aggregate({
    _sum: {
      totalAmount: true
    },
    where: {
      customerId
    }
  });

  return result._sum.totalAmount?.toNumber() ?? 0;
};
