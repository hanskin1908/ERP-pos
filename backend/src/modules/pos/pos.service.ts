import {
  PaymentMethod,
  Prisma,
  PosDraftStatus,
  PosSaleStatus,
  PosSessionStatus,
  PosTerminalStatus,
  SalesOrderStatus
} from '@prisma/client';

import env from '../../config/env';
import logger from '../../config/logger';
import { prisma } from '../../shared/prisma';
import { createInvoiceForOrder } from '../sales/sales.service';
import { recordPayment } from '../finance/finance.service';
import type {
  CloseSessionInput,
  CreateDraftInput,
  CreatePreSaleInput,
  CreateReturnInput,
  CreateSaleInput,
  CreateTerminalInput,
  ForceCloseSessionInput,
  ListDraftsQuery,
  ListPreSalesQuery,
  ListReturnsQuery,
  ListSalesQuery,
  ListSessionsQuery,
  OpenSessionInput,
  ReopenSessionInput,
  UpdateTerminalInput
} from './pos.schema';

const RECEIPT_PREFIX = 'POS';
const DRAFT_PREFIX = 'PD';

const generateDraftCode = () => `${DRAFT_PREFIX}-${Date.now().toString(36).toUpperCase()}`;

const generateReceiptNumber = (terminalCode?: string) => {
  const prefix = terminalCode ? `${RECEIPT_PREFIX}-${terminalCode}` : RECEIPT_PREFIX;
  return `${prefix}-${Date.now().toString(36).toUpperCase()}`;
};

const saleRelations = Prisma.validator<Prisma.PosSaleArgs>()({
  include: {
    session: {
      select: {
        id: true,
        openedAt: true,
        closedAt: true,
        status: true,
        terminal: {
          select: {
            id: true,
            code: true
          }
        }
      }
    },
    customer: {
      select: {
        id: true,
        name: true
      }
    },
    items: {
      include: {
        product: {
          select: {
            id: true,
            name: true,
            sku: true
          }
        }
      }
    },
    payments: true,
    returns: {
      include: {
        items: true
      }
    }
  }
});

const preSaleRelations = Prisma.validator<Prisma.SalesOrderArgs>()({
  include: {
    customer: {
      select: {
        id: true,
        name: true
      }
    },
    items: {
      include: {
        product: {
          select: {
            id: true,
            name: true,
            sku: true
          }
        }
      }
    }
  }
});

const returnRelations = Prisma.validator<Prisma.PosReturnArgs>()({
  include: {
    items: true,
    sale: {
      select: {
        id: true,
        receiptNumber: true,
        occurredAt: true,
        sessionId: true
      }
    },
    session: {
      select: {
        id: true,
        openedAt: true,
        terminal: {
          select: {
            id: true,
            code: true
          }
        }
      }
    }
  }
});

const sessionRelations = Prisma.validator<Prisma.PosSessionArgs>()({
  include: {
    terminal: {
      select: {
        id: true,
        code: true,
        label: true,
        status: true,
        warehouseId: true
      }
    },
    user: {
      select: {
        id: true,
        name: true,
        email: true
      }
    },
    closedBy: {
      select: {
        id: true,
        name: true,
        email: true
      }
    },
    sales: {
      where: {
        status: {
          in: [PosSaleStatus.COMPLETED, PosSaleStatus.REFUNDED]
        }
      },
      include: {
        payments: true
      }
    },
    returns: {
      include: {
        items: true
      }
    },
    _count: {
      select: {
        sales: true
      }
    }
  }
});

type SaleWithRelations = Prisma.PosSaleGetPayload<typeof saleRelations>;
type SaleItemWithProduct = SaleWithRelations['items'][number];
type SalePayment = SaleWithRelations['payments'][number];
type SaleReturnWithItems = SaleWithRelations['returns'][number];
type SaleReturnItem = SaleReturnWithItems['items'][number];
type SessionWithRelations = Prisma.PosSessionGetPayload<typeof sessionRelations>;
type SaleWithPayments = SessionWithRelations['sales'][number];
type SessionReturnWithItems = SessionWithRelations['returns'][number];
type ReturnWithRelations = Prisma.PosReturnGetPayload<typeof returnRelations>;

export type PosSaleResponse = Omit<
  SaleWithRelations,
  'totalAmount' | 'netAmount' | 'taxAmount' | 'discountAmount' | 'items' | 'payments'
> & {
  session: SaleWithRelations['session'];
  customer: SaleWithRelations['customer'];
  totalAmount: number;
  netAmount: number;
  taxAmount: number;
  discountAmount: number;
  items: Array<
    Omit<SaleItemWithProduct, 'unitPrice' | 'discountAmount' | 'lineTotal'> & {
      unitPrice: number;
      discountAmount: number;
      lineTotal: number;
    }
  >;
  payments: Array<
    Omit<SalePayment, 'amount' | 'tipAmount' | 'exchangeRate'> & {
      amount: number;
      tipAmount: number;
      exchangeRate: number | null;
    }
  >;
  returns: SaleReturnWithItems[];
};

export type PosPreSaleResponse = Omit<
  Prisma.SalesOrderGetPayload<typeof preSaleRelations>,
  'totalAmount' | 'items'
> & {
  totalAmount: number;
  items: Array<
    Omit<Prisma.SalesOrderItemGetPayload<typeof preSaleRelations['include']['items']>, 'unitPrice' | 'discountPct'> & {
      unitPrice: number;
      discountPct: number;
    }
  >;
};

export type PosReturnResponse = Omit<ReturnWithRelations, 'refundAmount' | 'netAmount' | 'taxAmount' | 'items'> & {
  refundAmount: number;
  netAmount: number;
  taxAmount: number;
  items: Array<
    Omit<SaleReturnItem, 'lineNet' | 'lineTax' | 'lineTotal' | 'unitNet'> & {
      unitNet: number;
      lineNet: number;
      lineTax: number;
      lineTotal: number;
    }
  >;
};

const decimalToNumber = (value: Prisma.Decimal | number | null | undefined, fallback = 0): number =>
  value === null || value === undefined ? fallback : new Prisma.Decimal(value).toNumber();

const decimalToNullableNumber = (value: Prisma.Decimal | number | null | undefined): number | null =>
  value === null || value === undefined ? null : new Prisma.Decimal(value).toNumber();

interface SessionMetrics {
  paymentsByMethod: Map<PaymentMethod | string, Prisma.Decimal>;
  tipsByMethod: Map<PaymentMethod | string, Prisma.Decimal>;
  refundsByMethod: Map<PaymentMethod | string, Prisma.Decimal>;
  netSales: Prisma.Decimal;
  taxTotal: Prisma.Decimal;
  refundTotal: Prisma.Decimal;
  tipTotal: Prisma.Decimal;
  saleCount: number;
}

const computeSessionMetrics = (
  sales: SaleWithPayments[],
  returns: SessionReturnWithItems[]
): SessionMetrics => {
  const paymentsByMethod = new Map<PaymentMethod | string, Prisma.Decimal>();
  const tipsByMethod = new Map<PaymentMethod | string, Prisma.Decimal>();
  const refundsByMethod = new Map<PaymentMethod | string, Prisma.Decimal>();
  let grossSales = new Prisma.Decimal(0);
  let taxAccumulator = new Prisma.Decimal(0);
  let refundAccumulator = new Prisma.Decimal(0);
  let refundTax = new Prisma.Decimal(0);
  let tipTotal = new Prisma.Decimal(0);

  for (const sale of sales) {
    if (sale.status === PosSaleStatus.COMPLETED) {
      grossSales = grossSales.plus(sale.netAmount);
      taxAccumulator = taxAccumulator.plus(sale.taxAmount);
    }

    for (const payment of sale.payments) {
      const amount = new Prisma.Decimal(payment.amount);
      const tips = new Prisma.Decimal(payment.tipAmount ?? 0);
      const paymentKey = payment.method;
      const current = paymentsByMethod.get(paymentKey) ?? new Prisma.Decimal(0);
      paymentsByMethod.set(paymentKey, current.plus(amount));

      if (!tips.isZero()) {
        const tipsCurrent = tipsByMethod.get(paymentKey) ?? new Prisma.Decimal(0);
        tipsByMethod.set(paymentKey, tipsCurrent.plus(tips));
        tipTotal = tipTotal.plus(tips);
      }
    }
  }

  for (const posReturn of returns) {
    refundAccumulator = refundAccumulator.plus(posReturn.netAmount);
    refundTax = refundTax.plus(posReturn.taxAmount);
    const key = posReturn.refundMethod;
    const current = refundsByMethod.get(key) ?? new Prisma.Decimal(0);
    refundsByMethod.set(key, current.plus(posReturn.refundAmount));
  }

  return {
    paymentsByMethod,
    tipsByMethod,
    refundsByMethod,
    netSales: grossSales.minus(refundAccumulator),
    taxTotal: taxAccumulator.minus(refundTax),
    refundTotal: refundAccumulator,
    tipTotal,
    saleCount: sales.length
  };
};

const paymentsMapToObject = (map: Map<string, Prisma.Decimal>) => {
  if (!map.size) {
    return null;
  }
  return Object.fromEntries(Array.from(map.entries()).map(([method, amount]) => [method, amount.toNumber()]));
};

const mapJsonBreakdown = (value: Prisma.JsonValue | null | undefined) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .map(([method, amount]) => (typeof amount === 'number' ? [method, amount] : null))
    .filter((entry): entry is [string, number] => entry !== null);

  if (!entries.length) {
    return null;
  }

  return Object.fromEntries(entries);
};

const normalizeCashMovements = (movements?: CloseSessionInput['cashMovements']) => {
  if (!movements?.length) {
    return null;
  }
  return movements.map((movement) => ({
    type: movement.type,
    amount: movement.amount,
    note: movement.note?.trim() || null
  }));
};

const mapCashMovements = (value: Prisma.JsonValue | null | undefined) => {
  if (!Array.isArray(value)) {
    return null;
  }
  const mapped = value
    .map((entry) => {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        return null;
      }
      const type = (entry as { type?: unknown }).type;
      const amount = (entry as { amount?: unknown }).amount;
      if ((type === 'IN' || type === 'OUT') && typeof amount === 'number') {
        const note = (entry as { note?: unknown }).note;
        return {
          type,
          amount,
          note: typeof note === 'string' && note.length > 0 ? note : null
        };
      }
      return null;
    })
    .filter(
      (
        item
      ): item is {
        type: 'IN' | 'OUT';
        amount: number;
        note: string | null;
      } => item !== null
    );

  return mapped.length ? mapped : null;
};

const serializeSale = (sale: SaleWithRelations): PosSaleResponse => ({
  ...sale,
  totalAmount: decimalToNumber(sale.totalAmount),
  netAmount: decimalToNumber(sale.netAmount),
  taxAmount: decimalToNumber(sale.taxAmount),
  discountAmount: decimalToNumber(sale.discountAmount),
  items: sale.items.map((item) => ({
    ...item,
    unitPrice: decimalToNumber(item.unitPrice),
    discountAmount: decimalToNumber(item.discountAmount),
    lineTotal: decimalToNumber(item.lineTotal)
  })),
  payments: sale.payments.map((payment) => ({
    ...payment,
    amount: decimalToNumber(payment.amount),
    tipAmount: decimalToNumber(payment.tipAmount ?? 0),
    exchangeRate: decimalToNullableNumber(payment.exchangeRate)
  }))
});

const serializePreSale = (order: Prisma.SalesOrderGetPayload<typeof preSaleRelations>): PosPreSaleResponse => ({
  ...order,
  totalAmount: decimalToNumber(order.totalAmount),
  items: order.items.map((item) => ({
    ...item,
    unitPrice: decimalToNumber(item.unitPrice),
    discountPct: decimalToNumber(item.discountPct)
  }))
});

const serializeReturn = (posReturn: ReturnWithRelations): PosReturnResponse => ({
  ...posReturn,
  refundAmount: decimalToNumber(posReturn.refundAmount),
  netAmount: decimalToNumber(posReturn.netAmount),
  taxAmount: decimalToNumber(posReturn.taxAmount),
  items: posReturn.items.map((item) => ({
    ...item,
    unitNet: decimalToNumber(item.unitNet),
    lineNet: decimalToNumber(item.lineNet),
    lineTax: decimalToNumber(item.lineTax),
    lineTotal: decimalToNumber(item.lineTotal)
  }))
});

const serializeSession = (session: SessionWithRelations) => {
  const {
    sales,
    returns,
    _count,
    closedBy,
    closingCashMovements,
    paymentsBreakdown,
    tipsBreakdown,
    refundsBreakdown,
    netSales,
    taxTotal,
    refundTotal,
    totalTips,
    ...rest
  } = session;

  const metrics = computeSessionMetrics(sales as SaleWithPayments[], returns as SessionReturnWithItems[]);
  const paymentsSummary = mapJsonBreakdown(paymentsBreakdown) ?? paymentsMapToObject(metrics.paymentsByMethod);
  const tipsSummary = mapJsonBreakdown(tipsBreakdown) ?? paymentsMapToObject(metrics.tipsByMethod);
  const refundsSummary = mapJsonBreakdown(refundsBreakdown) ?? paymentsMapToObject(metrics.refundsByMethod);
  const movements = mapCashMovements(closingCashMovements);

  return {
    ...rest,
    openingFloat: decimalToNullableNumber(rest.openingFloat),
    closingFloat: decimalToNullableNumber(rest.closingFloat),
    expectedCash: decimalToNullableNumber(rest.expectedCash),
    cashDiff: decimalToNullableNumber(rest.cashDiff),
    manualCashIn: decimalToNullableNumber(rest.manualCashIn),
    manualCashOut: decimalToNullableNumber(rest.manualCashOut),
    cashTolerance: decimalToNullableNumber(rest.cashTolerance),
    netSales: netSales ? decimalToNumber(netSales) : metrics.netSales.toNumber(),
    taxTotal: taxTotal ? decimalToNumber(taxTotal) : metrics.taxTotal.toNumber(),
    refundTotal: refundTotal ? decimalToNumber(refundTotal) : metrics.refundTotal.toNumber(),
    paymentsBreakdown: paymentsSummary,
    tipsBreakdown: tipsSummary,
    refundsBreakdown: refundsSummary,
    totalTips: totalTips ? decimalToNumber(totalTips) : metrics.tipTotal.toNumber(),
    closingCashMovements: movements,
    closedBy: closedBy
      ? {
          id: closedBy.id,
          name: closedBy.name,
          email: closedBy.email
        }
      : null,
    salesCount: metrics.saleCount ?? _count?.sales ?? 0
  };
};

const ensureTerminalIsActive = (terminal: { status: PosTerminalStatus }) => {
  if (terminal.status !== PosTerminalStatus.ACTIVE) {
    const error = new Error('El terminal no esta activo');
    (error as Error & { status?: number }).status = 400;
    throw error;
  }
};

const buildPaymentRecords = (payments: CreateSaleInput['payments']) =>
  payments.map((payment) => ({
    method: payment.method,
    amount: new Prisma.Decimal(payment.amount),
    tipAmount: payment.tipAmount !== undefined ? new Prisma.Decimal(payment.tipAmount) : new Prisma.Decimal(0),
    currencyCode: payment.currencyCode?.toUpperCase(),
    exchangeRate: payment.exchangeRate !== undefined ? new Prisma.Decimal(payment.exchangeRate) : null,
    reference: payment.reference?.trim()
  }));

const mapReturnUsage = async (
  tx: Prisma.TransactionClient,
  saleId: string,
  saleItemIds: string[]
) => {
  if (!saleItemIds.length) {
    return new Map<string, number>();
  }

  const grouped = await tx.posReturnItem.groupBy({
    by: ['saleItemId'],
    where: {
      saleItemId: {
        in: saleItemIds
      },
      return: {
        saleId
      }
    },
    _sum: {
      quantity: true
    }
  });

  return new Map(grouped.map((entry) => [entry.saleItemId, entry._sum.quantity ?? 0]));
};

const buildReturnLines = (
  sale: SaleWithRelations,
  items: CreateReturnInput['items']
) => {
  const itemsById = new Map(sale.items.map((item) => [item.id, item]));
  const saleNet = sale.items.reduce((acc, item) => acc.plus(item.lineTotal), new Prisma.Decimal(0));

  return items.map((requested) => {
    const saleItem = itemsById.get(requested.saleItemId);
    if (!saleItem) {
      const error = new Error('item de venta no encontrado');
      (error as Error & { status?: number }).status = 404;
      throw error;
    }

    const unitNet = new Prisma.Decimal(saleItem.lineTotal).dividedBy(saleItem.quantity);
    const lineNet = unitNet.mul(requested.quantity);
    let lineTax = new Prisma.Decimal(0);
    if (!saleNet.isZero()) {
      const ratio = lineNet.dividedBy(saleNet);
      lineTax = new Prisma.Decimal(sale.taxAmount).mul(ratio);
    }

    return {
      saleItem,
      requested,
      unitNet,
      lineNet,
      lineTax,
      lineTotal: lineNet.plus(lineTax)
    };
  });
};

export const listTerminals = () =>
  prisma.posTerminal.findMany({
    include: {
      warehouse: {
        select: {
          id: true,
          name: true
        }
      },
      sessions: {
        select: {
          id: true,
          openedAt: true,
          user: {
            select: {
              id: true,
              name: true,
              email: true
            }
          },
          status: true,
          openingNote: true,
          closingNote: true
        },
        orderBy: {
          openedAt: 'desc'
        },
        take: 5
      }
    }
  });

export const createTerminal = async (input: CreateTerminalInput) =>
  prisma.posTerminal.create({
    data: {
      code: input.code,
      label: input.label,
      warehouseId: input.warehouseId,
      isPrimary: input.isPrimary ?? false,
      status: PosTerminalStatus.ACTIVE
    }
  });

export const updateTerminal = async (terminalId: string, input: UpdateTerminalInput) =>
  prisma.posTerminal.update({
    where: { id: terminalId },
    data: input
  });

export const openSession = async (input: OpenSessionInput, userId: string) => {
  return prisma.$transaction(async (tx) => {
    const terminal = await tx.posTerminal.findUnique({ where: { id: input.terminalId } });
    if (!terminal) {
      const error = new Error('Terminal no encontrado');
      (error as Error & { status?: number }).status = 404;
      throw error;
    }

    ensureTerminalIsActive(terminal);

    const existing = await tx.posSession.findFirst({
      where: {
        terminalId: terminal.id,
        status: PosSessionStatus.OPEN
      }
    });

    if (existing) {
      const error = new Error('Ya existe un turno abierto para este terminal');
      (error as Error & { status?: number }).status = 409;
      throw error;
    }

    const session = await tx.posSession.create({
      data: {
        terminalId: terminal.id,
        userId,
        openingFloat: input.openingFloat !== undefined ? new Prisma.Decimal(input.openingFloat) : undefined,
        openingNote: input.note?.trim() ? input.note.trim() : undefined
      },
      include: sessionRelations.include
    });

    logger.info({ sessionId: session.id }, 'POS session opened');

    return serializeSession(session as SessionWithRelations);
  });
};

const applyCloseSession = async (
  sessionId: string,
  input: CloseSessionInput,
  closedById: string,
  options: { status?: PosSessionStatus; reason?: string } = {}
) => {
  return prisma.$transaction(async (tx) => {
    const session = await tx.posSession.findUnique({
      where: { id: sessionId },
      include: {
        terminal: true,
        sales: {
          where: {
            status: {
              in: [PosSaleStatus.COMPLETED, PosSaleStatus.REFUNDED]
            }
          },
          include: {
            payments: true
          }
        },
        returns: {
          include: {
            items: true
          }
        }
      }
    });

    if (!session) {
      const error = new Error('Sesion POS no encontrada');
      (error as Error & { status?: number }).status = 404;
      throw error;
    }

    if (session.status !== PosSessionStatus.OPEN) {
      const error = new Error('La sesion ya fue cerrada');
      (error as Error & { status?: number }).status = 409;
      throw error;
    }

    const normalizedMovements = normalizeCashMovements(input.cashMovements);
    let movementCashIn = new Prisma.Decimal(0);
    let movementCashOut = new Prisma.Decimal(0);
    if (normalizedMovements) {
      for (const movement of normalizedMovements) {
        const amountDecimal = new Prisma.Decimal(movement.amount);
        if (movement.type === 'IN') {
          movementCashIn = movementCashIn.plus(amountDecimal);
        } else {
          movementCashOut = movementCashOut.plus(amountDecimal);
        }
      }
    }

    const metrics = computeSessionMetrics(
      session.sales as SaleWithPayments[],
      session.returns as SessionReturnWithItems[]
    );
    const paymentsBreakdownData = paymentsMapToObject(metrics.paymentsByMethod);
    const tipsBreakdownData = paymentsMapToObject(metrics.tipsByMethod);
    const refundsBreakdownData = paymentsMapToObject(metrics.refundsByMethod);

    const opening = session.openingFloat ? new Prisma.Decimal(session.openingFloat) : new Prisma.Decimal(0);
    const cashPayments = metrics.paymentsByMethod.get(PaymentMethod.CASH) ?? new Prisma.Decimal(0);
    const cashTips = metrics.tipsByMethod.get(PaymentMethod.CASH) ?? new Prisma.Decimal(0);
    const cashRefunds = metrics.refundsByMethod.get(PaymentMethod.CASH) ?? new Prisma.Decimal(0);

    const manualCashIn = new Prisma.Decimal(input.cashInAdjustments ?? 0).plus(movementCashIn);
    const manualCashOut = new Prisma.Decimal(input.cashOutAdjustments ?? 0).plus(movementCashOut);

    const closingFloat =
      input.closingFloat !== undefined ? new Prisma.Decimal(input.closingFloat) : undefined;

    const cashTolerance = new Prisma.Decimal(input.tolerance ?? env.POS_CASH_TOLERANCE);

    const expectedCash = opening
      .plus(cashPayments)
      .plus(cashTips)
      .plus(manualCashIn)
      .minus(manualCashOut)
      .minus(cashRefunds);

    const countedCash = closingFloat ?? new Prisma.Decimal(0);
    const diff = countedCash.minus(expectedCash);

    const status = options.status ?? PosSessionStatus.CLOSED;

    await tx.posSession.update({
      where: { id: sessionId },
      data: {
        status,
        closedAt: new Date(),
        closingFloat,
        expectedCash,
        cashDiff: diff,
        manualCashIn,
        manualCashOut,
        cashTolerance,
        closingNote: input.note?.trim() ? input.note.trim() : session.closingNote ?? undefined,
        paymentsBreakdown: paymentsBreakdownData ?? Prisma.JsonNull,
        tipsBreakdown: tipsBreakdownData ?? Prisma.JsonNull,
        refundsBreakdown: refundsBreakdownData ?? Prisma.JsonNull,
        totalTips: metrics.tipTotal,
        closingCashMovements: normalizedMovements ?? Prisma.JsonNull,
        netSales: metrics.netSales,
        taxTotal: metrics.taxTotal,
        refundTotal: metrics.refundTotal,
        closedById,
        forceClosedReason: options.reason ?? null
      }
    });

    const updated = await tx.posSession.findUnique({ where: { id: sessionId }, include: sessionRelations.include });

    logger.info({ sessionId, status }, 'POS session closed');

    return serializeSession(updated as SessionWithRelations);
  });
};

export const closeSession = (sessionId: string, input: CloseSessionInput, closedById: string) =>
  applyCloseSession(sessionId, input, closedById);

export const forceCloseSession = (
  sessionId: string,
  input: ForceCloseSessionInput,
  closedById: string
) => applyCloseSession(sessionId, input, closedById, { status: PosSessionStatus.FORCE_CLOSED, reason: input.reason });

export const reopenSession = async (
  sessionId: string,
  input: ReopenSessionInput,
  userId: string
) => {
  const session = await prisma.posSession.findUnique({ where: { id: sessionId }, include: sessionRelations.include });
  if (!session) {
    const error = new Error('Sesion POS no encontrada');
    (error as Error & { status?: number }).status = 404;
    throw error;
  }

  if (session.status === PosSessionStatus.OPEN) {
    return serializeSession(session as SessionWithRelations);
  }

  const reopened = await prisma.posSession.update({
    where: { id: sessionId },
    data: {
      status: PosSessionStatus.OPEN,
      closedAt: null,
      closingFloat: null,
      expectedCash: null,
      cashDiff: null,
      manualCashIn: null,
      manualCashOut: null,
      closingNote: input.note?.trim() || null,
      closingCashMovements: Prisma.JsonNull,
      paymentsBreakdown: Prisma.JsonNull,
      tipsBreakdown: Prisma.JsonNull,
      refundsBreakdown: Prisma.JsonNull,
      totalTips: null,
      netSales: null,
      taxTotal: null,
      refundTotal: null,
      forceClosedReason: null,
      closedById: null
    },
    include: sessionRelations.include
  });

  logger.info({ sessionId }, 'POS session reopened');

  return serializeSession(reopened as SessionWithRelations);
};

export const listSessions = async (filters?: ListSessionsQuery) => {
  const sessions = await prisma.posSession.findMany({
    where: {
      terminalId: filters?.terminalId,
      status: filters?.onlyOpen ? PosSessionStatus.OPEN : filters?.status,
      userId: filters?.userId,
      openedAt:
        filters?.from || filters?.to
          ? {
              gte: filters?.from,
              lte: filters?.to
            }
          : undefined
    },
    orderBy: {
      openedAt: 'desc'
    },
    include: sessionRelations.include
  });

  return sessions.map((session) => serializeSession(session as SessionWithRelations));
};

export const createDraft = async (input: CreateDraftInput, createdById?: string) =>
  prisma.posDraft.create({
    data: {
      code: input.code ?? generateDraftCode(),
      customerId: input.customerId,
      createdById,
      status: PosDraftStatus.PENDING,
      items: {
        create: input.items.map((item) => ({
          quantity: item.quantity,
          unitPrice: new Prisma.Decimal(item.unitPrice ?? 0),
          discountAmount: new Prisma.Decimal(item.discountAmount ?? 0),
          product: {
            connect: {
              id: item.productId
            }
          }
        }))
      }
    },
    include: {
      items: true,
      customer: true
    }
  });

export const listDrafts = async (params?: ListDraftsQuery) =>
  prisma.posDraft.findMany({
    where: {
      status: params?.status
    },
    include: {
      items: true,
      customer: true,
      createdBy: {
        select: {
          id: true,
          name: true,
          email: true
        }
      }
    }
  });

export const getDraftById = async (draftId: string) => {
  const draft = await prisma.posDraft.findUnique({
    where: { id: draftId },
    include: {
      items: true,
      customer: true,
      createdBy: {
        select: {
          id: true,
          name: true,
          email: true
        }
      }
    }
  });

  if (!draft) {
    const error = new Error('Borrador no encontrado');
    (error as Error & { status?: number }).status = 404;
    throw error;
  }

  return draft;
};

export const cancelDraft = async (draftId: string) =>
  prisma.posDraft.update({
    where: { id: draftId },
    data: {
      status: PosDraftStatus.CANCELLED
    }
  });

export const listSales = async (filters?: ListSalesQuery): Promise<PosSaleResponse[]> => {
  const where: Prisma.PosSaleWhereInput = {
    sessionId: filters?.sessionId,
    customerId: filters?.customerId,
    receiptNumber: filters?.receiptNumber ? filters.receiptNumber.trim() : undefined,
    session: filters?.terminalId
      ? {
          terminalId: filters.terminalId
        }
      : undefined
  };

  const sales = await prisma.posSale.findMany({
    where,
    include: saleRelations.include,
    orderBy: {
      occurredAt: 'desc'
    },
    take: filters?.limit ?? 50
  });

  return sales.map(serializeSale);
};

export const getSaleById = async (
  saleId: string,
  options?: { includeClosed?: boolean }
): Promise<PosSaleResponse> => {
  const sale = await prisma.posSale.findUnique({
      where: { id: saleId },
      include: saleRelations.include
  });

  if (!sale) {
    const error = new Error('Venta POS no encontrada');
    (error as Error & { status?: number }).status = 404;
    throw error;
  }
  if (sale.session.status !== PosSessionStatus.OPEN && !options?.includeClosed) {
    const error = new Error('La venta pertenece a un turno cerrado o forzado; reimpresion no permitida');
    (error as Error & { status?: number }).status = 409;
    throw error;
  }

  return serializeSale(sale);
};

const calculateSaleTotals = (input: CreateSaleInput, products: Map<string, { id: string; unitPrice: Prisma.Decimal | number | null; name: string }>) => {
  let totalAmount = new Prisma.Decimal(0);
  let totalDiscount = new Prisma.Decimal(0);

  const preparedItems = input.items.map((item) => {
    const product = products.get(item.productId);
    if (!product) {
      const error = new Error('Producto no encontrado');
      (error as Error & { status?: number }).status = 404;
      throw error;
    }

    const unitPrice = new Prisma.Decimal(item.unitPrice ?? product.unitPrice ?? 0);
    const quantity = new Prisma.Decimal(item.quantity);
    const grossTotal = unitPrice.mul(quantity);
    const discountAmount = new Prisma.Decimal(item.discountAmount ?? 0);

    if (discountAmount.greaterThan(grossTotal)) {
      const error = new Error(`El descuento para ${product.name} es mayor al total de la linea`);
      (error as Error & { status?: number }).status = 400;
      throw error;
    }

    totalAmount = totalAmount.plus(grossTotal);
    totalDiscount = totalDiscount.plus(discountAmount);

    const discountPct = grossTotal.isZero()
      ? new Prisma.Decimal(0)
      : discountAmount.dividedBy(grossTotal).mul(100);

    return {
      productId: item.productId,
      quantity: item.quantity,
      unitPrice,
      discountAmount,
      lineTotal: grossTotal.minus(discountAmount),
      discountPct
    };
  });

  const netBeforeTax = totalAmount.minus(totalDiscount);

  let taxAmount = input.taxAmount ? new Prisma.Decimal(input.taxAmount) : new Prisma.Decimal(0);
  if (input.taxRatePct !== undefined) {
    const rate = new Prisma.Decimal(input.taxRatePct).dividedBy(100);
    taxAmount = netBeforeTax.mul(rate);
  }

  const netAmount = netBeforeTax.plus(taxAmount);

  return { preparedItems, totalAmount, totalDiscount, netAmount, taxAmount };
};

export const createSale = async (input: CreateSaleInput, cashierId: string): Promise<PosSaleResponse> => {
  const saleRecord = await prisma.$transaction(async (tx) => {
    const session = await tx.posSession.findUnique({
      where: { id: input.sessionId },
      include: {
        terminal: {
          include: {
            warehouse: true
          }
        }
      }
    });

    if (!session) {
      const error = new Error('Sesion POS no encontrada');
      (error as Error & { status?: number }).status = 404;
      throw error;
    }

    if (session.status !== PosSessionStatus.OPEN) {
      const error = new Error('La sesion no esta abierta');
      (error as Error & { status?: number }).status = 409;
      throw error;
    }

    if (!session.terminal?.warehouseId) {
      const error = new Error('El terminal no tiene un almacen asociado');
      (error as Error & { status?: number }).status = 400;
      throw error;
    }

    let draftToUpdate: { id: string } | null = null;
    if (input.draftId) {
      const draft = await tx.posDraft.findUnique({ where: { id: input.draftId } });
      if (!draft) {
        const error = new Error('Borrador POS no encontrado');
        (error as Error & { status?: number }).status = 404;
        throw error;
      }
      if (draft.status !== PosDraftStatus.PENDING) {
        const error = new Error('El borrador ya fue utilizado o cancelado');
        (error as Error & { status?: number }).status = 409;
        throw error;
      }
      draftToUpdate = { id: draft.id };
    }

    const productIds = input.items.map((item) => item.productId);
    const products = await tx.product.findMany({
      where: { id: { in: productIds } },
      select: { id: true, unitPrice: true, name: true }
    });

    const productMap = new Map(products.map((product) => [product.id, product]));

    const { preparedItems, netAmount, taxAmount, totalDiscount, totalAmount } = calculateSaleTotals(
      input,
      productMap
    );

    const paymentTotals = input.payments.reduce(
      (acc, payment) => {
        const amountDecimal = new Prisma.Decimal(payment.amount);
        return acc.plus(amountDecimal);
      },
      new Prisma.Decimal(0)
    );

    const tolerance = new Prisma.Decimal(0.01);
    if (paymentTotals.minus(netAmount).abs().greaterThan(tolerance)) {
      const error = new Error('La suma de los pagos no coincide con el total de la venta');
      (error as Error & { status?: number }).status = 400;
      throw error;
    }

    let linkedSalesOrderId = input.salesOrderId;
    if (!linkedSalesOrderId && input.createSalesOrder) {
      if (!input.customerId) {
        const error = new Error('Debes especificar customerId para crear orden');
        (error as Error & { status?: number }).status = 400;
        throw error;
      }

      const order = await tx.salesOrder.create({
        data: {
          orderNumber: `POS-${Date.now()}`,
          customerId: input.customerId,
          status: SalesOrderStatus.CONFIRMED,
          totalAmount: netAmount,
          items: {
            create: preparedItems.map((item) => ({
              quantity: item.quantity,
              unitPrice: item.unitPrice,
              discountPct: item.discountPct ?? new Prisma.Decimal(0),
              product: {
                connect: {
                  id: item.productId
                }
              }
            }))
          }
        }
      });

      linkedSalesOrderId = order.id;
    }

    const receiptNumber = input.manualReceiptNumber ?? generateReceiptNumber(session.terminal.code);

    const saleRecord = await tx.posSale.create({
      data: {
        receiptNumber,
        sessionId: session.id,
        cashierId,
        customerId: input.customerId,
        salesOrderId: linkedSalesOrderId,
        totalAmount,
        taxAmount,
        discountAmount: totalDiscount,
        netAmount,
        status: PosSaleStatus.COMPLETED,
        occurredAt: input.occurredAt ?? new Date(),
        items: {
          create: preparedItems.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            discountAmount: item.discountAmount,
            lineTotal: item.lineTotal
          }))
        },
        payments: {
          create: buildPaymentRecords(input.payments)
        }
      },
      include: saleRelations.include
    });

    if (draftToUpdate) {
      await tx.posDraft.update({
        where: { id: draftToUpdate.id },
        data: {
          status: PosDraftStatus.CONVERTED,
          saleId: saleRecord.id
        }
      });
    }

    for (const item of preparedItems) {
      const stockRecord = await tx.inventoryStock.findUnique({
        where: {
          productId_warehouseId: {
            productId: item.productId,
            warehouseId: session.terminal.warehouseId
          }
        }
      });

      const productInfo = productMap.get(item.productId);
      const productLabel = productInfo?.name ?? productInfo?.id ?? item.productId;
      if (!stockRecord || stockRecord.quantity < item.quantity) {
        const available = stockRecord ? Number(stockRecord.quantity) : 0;
        const error = new Error(
          `No hay stock suficiente para ${productLabel}. Disponible: ${available}, solicitado: ${item.quantity}`
        );
        (error as Error & { status?: number }).status = 409;
        throw error;
      }

      await tx.inventoryStock.update({
        where: {
          productId_warehouseId: {
            productId: item.productId,
            warehouseId: session.terminal.warehouseId
          }
        },
        data: {
          quantity: {
            decrement: item.quantity
          }
        }
      });

      await tx.inventoryMovement.create({
        data: {
          productId: item.productId,
          warehouseId: session.terminal.warehouseId,
          quantity: -item.quantity,
          type: 'OUTBOUND',
          reason: `Venta POS ${saleRecord.receiptNumber}`,
          referenceId: saleRecord.id
        }
      });
    }

    await tx.ledgerEntry.create({
      data: {
        userId: cashierId,
        reference: saleRecord.receiptNumber,
        type: 'CREDIT',
        amount: netAmount,
        memo: `Venta POS registrada (${saleRecord.receiptNumber})`
      }
    });

    if (saleRecord.salesOrderId) {
      try {
        const invoice = await createInvoiceForOrder(saleRecord.salesOrderId, {}, cashierId);
        for (const payment of saleRecord.payments) {
          await recordPayment(
            {
              invoiceId: invoice.id,
              amount: decimalToNumber(payment.amount),
              method: payment.method
            },
            cashierId
          );
        }
      } catch (error) {
        logger.error({ saleId: saleRecord.id, error }, 'Failed to finalize invoice/payment for POS sale');
      }
    }

    logger.info({ saleId: saleRecord.id, receiptNumber: saleRecord.receiptNumber }, 'POS sale registrada');

    return saleRecord;
  });

  return serializeSale(saleRecord);
};

export const createReturn = async (input: CreateReturnInput, cashierId: string): Promise<PosReturnResponse> => {
  const posReturn = await prisma.$transaction(async (tx) => {
    const session = await tx.posSession.findUnique({
      where: { id: input.sessionId },
      include: {
        terminal: {
          include: {
            warehouse: true
          }
        }
      }
    });

    if (!session) {
      const error = new Error('Sesion POS no encontrada');
      (error as Error & { status?: number }).status = 404;
      throw error;
    }

    if (session.status !== PosSessionStatus.OPEN) {
      const error = new Error('Solo se pueden registrar devoluciones en sesiones abiertas');
      (error as Error & { status?: number }).status = 409;
      throw error;
    }

    if (!session.terminal?.warehouseId) {
      const error = new Error('El terminal no tiene almacen asociado');
      (error as Error & { status?: number }).status = 400;
      throw error;
    }

    const sale = await tx.posSale.findUnique({
      where: { id: input.saleId },
      include: saleRelations.include
    });

    if (!sale) {
      const error = new Error('Venta POS no encontrada');
      (error as Error & { status?: number }).status = 404;
      throw error;
    }

    if (sale.sessionId !== session.id) {
      const error = new Error('La venta no pertenece a la sesion indicada');
      (error as Error & { status?: number }).status = 400;
      throw error;
    }

    const saleItemIds = input.items.map((item) => item.saleItemId);
    const alreadyReturned = await mapReturnUsage(tx, sale.id, saleItemIds);

    const lines = buildReturnLines(sale, input.items).map((line) => {
      const consumed = alreadyReturned.get(line.saleItem.id) ?? 0;
      const remaining = line.saleItem.quantity - consumed;
      if (line.requested.quantity > remaining) {
        const error = new Error('La cantidad a devolver excede lo permitido');
        (error as Error & { status?: number }).status = 400;
        throw error;
      }
      return line;
    });

    const totalNet = lines.reduce((acc, line) => acc.plus(line.lineNet), new Prisma.Decimal(0));
    const totalTax = lines.reduce((acc, line) => acc.plus(line.lineTax), new Prisma.Decimal(0));
    const calculatedRefund = totalNet.plus(totalTax);

    const refundAmount = input.refundAmount !== undefined
      ? new Prisma.Decimal(input.refundAmount)
      : calculatedRefund;

    if (refundAmount.greaterThan(calculatedRefund.plus(new Prisma.Decimal(0.01)))) {
      const error = new Error('El reembolso supera el calculo permitido');
      (error as Error & { status?: number }).status = 400;
      throw error;
    }

    const created = await tx.posReturn.create({
      data: {
        sessionId: session.id,
        saleId: sale.id,
        cashierId,
        refundMethod: input.refundMethod,
        refundAmount,
        netAmount: totalNet,
        taxAmount: totalTax,
        note: input.note?.trim() || null,
        reference: input.reference?.trim() || null,
        items: {
          create: lines.map((line) => ({
            saleItemId: line.saleItem.id,
            quantity: line.requested.quantity,
            unitNet: line.unitNet,
            lineNet: line.lineNet,
            lineTax: line.lineTax,
            lineTotal: line.lineTotal
          }))
        }
      },
      include: returnRelations.include
    });

    for (const line of lines) {
      await tx.inventoryStock.upsert({
        where: {
          productId_warehouseId: {
            productId: line.saleItem.productId,
            warehouseId: session.terminal.warehouseId
          }
        },
        update: {
          quantity: {
            increment: line.requested.quantity
          }
        },
        create: {
          productId: line.saleItem.productId,
          warehouseId: session.terminal.warehouseId,
          quantity: line.requested.quantity
        }
      });

      await tx.inventoryMovement.create({
        data: {
          productId: line.saleItem.productId,
          warehouseId: session.terminal.warehouseId,
          quantity: line.requested.quantity,
          type: 'INBOUND',
          reason: `Devolucion POS ${sale.receiptNumber}`,
          referenceId: sale.id
        }
      });
    }

    await tx.ledgerEntry.create({
      data: {
        userId: cashierId,
        reference: sale.receiptNumber,
        type: 'DEBIT',
        amount: refundAmount,
        memo: `Devolucion POS registrada (${sale.receiptNumber})`
      }
    });

    logger.info({ returnId: created.id, saleId: created.saleId }, 'POS return recorded');

    return created;
  });

  return serializeReturn(posReturn);
};

export const listReturns = async (filters?: ListReturnsQuery): Promise<PosReturnResponse[]> => {
  const returns = await prisma.posReturn.findMany({
    where: {
      sessionId: filters?.sessionId,
      saleId: filters?.saleId
    },
    include: returnRelations.include,
    orderBy: {
      createdAt: 'desc'
    },
    take: filters?.limit ?? 50
  });

  return returns.map(serializeReturn);
};

export const createPreSale = async (input: CreatePreSaleInput, createdById?: string) => {
  if (!input.customerId) {
    const error = new Error('customerId es obligatorio para crear pre-venta');
    (error as Error & { status?: number }).status = 400;
    throw error;
  }

  let preSaleTotal = new Prisma.Decimal(0);

  const itemsData = input.items.map((item) => {
    const unitPrice = new Prisma.Decimal(item.unitPrice ?? 0);
    const quantityDecimal = new Prisma.Decimal(item.quantity);
    const discountPct = new Prisma.Decimal(item.discountPct ?? 0);
    const discountFactor = discountPct.dividedBy(100);
    const lineNet = unitPrice.mul(quantityDecimal).mul(new Prisma.Decimal(1).minus(discountFactor));

    preSaleTotal = preSaleTotal.plus(lineNet);

    return {
      quantity: item.quantity,
      unitPrice,
      discountPct,
      product: {
        connect: {
          id: item.productId
        }
      }
    };
  });

  const order = await prisma.salesOrder.create({
    data: {
      orderNumber: `PRE-${Date.now()}`,
      customerId: input.customerId,
      status: SalesOrderStatus.DRAFT,
      ownerId: createdById,
      totalAmount: preSaleTotal,
      items: {
        create: itemsData
      }
    },
    include: preSaleRelations.include
  });

  return serializePreSale(order as Prisma.SalesOrderGetPayload<typeof preSaleRelations>);
};

export const listPreSales = async (params?: ListPreSalesQuery) => {
  const orders = await prisma.salesOrder.findMany({
    where: {
      status: SalesOrderStatus.DRAFT
    },
    orderBy: {
      createdAt: 'desc'
    },
    take: params?.limit ?? 50,
    include: preSaleRelations.include
  });

  return orders.map(serializePreSale);
};
