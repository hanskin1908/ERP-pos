import { Router } from 'express';

import { authenticate } from '../../middleware/auth';
import {
  createPurchaseOrderSchema,
  updatePurchaseOrderStatusSchema,
  receivePurchaseOrderSchema,
  createSupplierSchema
} from './procurement.schema';
import {
  createPurchaseOrder,
  listPurchaseOrders,
  updatePurchaseOrderStatus,
  receivePurchaseOrder,
  createSupplier,
  listSuppliers
} from './procurement.service';

const router = Router();

router.post('/orders', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = createPurchaseOrderSchema.parse(req.body);
    const order = await createPurchaseOrder(payload, req.auth?.userId);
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
      const orders = await listPurchaseOrders();
      res.json(orders);
    } catch (error) {
      next(error);
    }
  }
);

router.patch('/orders/:id/status', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = updatePurchaseOrderStatusSchema.parse(req.body);
    const order = await updatePurchaseOrderStatus(req.params.id, payload);
    res.json(order);
  } catch (error) {
    next(error);
  }
});

router.post('/orders/:id/receive', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = receivePurchaseOrderSchema.parse(req.body);
    const order = await receivePurchaseOrder(req.params.id, payload, req.auth?.userId);
    res.json(order);
  } catch (error) {
    next(error);
  }
});

router.get(
  '/suppliers',
  authenticate(['admin', 'manager', 'analyst', 'viewer']),
  async (_req, res, next) => {
    try {
      const suppliers = await listSuppliers();
      res.json(suppliers);
    } catch (error) {
      next(error);
    }
  }
);

router.post('/suppliers', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = createSupplierSchema.parse(req.body);
    const supplier = await createSupplier(payload);
    res.status(201).json(supplier);
  } catch (error) {
    next(error);
  }
});

export default router;
