import { Router } from 'express';

import { authenticate } from '../../middleware/auth';
import {
  createSalesOrderSchema,
  updateSalesOrderStatusSchema,
  createInvoiceSchema
} from './sales.schema';
import {
  createSalesOrder,
  listSalesOrders,
  updateSalesOrderStatus,
  createInvoiceForOrder,
  listInvoices
} from './sales.service';

const router = Router();

router.post('/orders', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = createSalesOrderSchema.parse(req.body);
    const order = await createSalesOrder(payload, req.auth?.userId);
    res.status(201).json(order);
  } catch (error) {
    next(error);
  }
});

router.get(
  '/orders',
  authenticate(['admin', 'manager', 'analyst', 'viewer']),
  async (_req, res, next) => {
    try {
      const orders = await listSalesOrders();
      res.json(orders);
    } catch (error) {
      next(error);
    }
  }
);

router.patch('/orders/:id/status', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = updateSalesOrderStatusSchema.parse(req.body);
    const order = await updateSalesOrderStatus(req.params.id, payload);
    res.json(order);
  } catch (error) {
    next(error);
  }
});

router.post('/orders/:id/invoices', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = createInvoiceSchema.parse(req.body);
    const invoice = await createInvoiceForOrder(req.params.id, payload, req.auth?.userId);
    res.status(201).json(invoice);
  } catch (error) {
    next(error);
  }
});

router.get(
  '/invoices',
  authenticate(['admin', 'manager', 'analyst', 'viewer']),
  async (_req, res, next) => {
    try {
      const invoices = await listInvoices();
      res.json(invoices);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
