import { Router } from 'express';

import { authenticate } from '../../middleware/auth';
import {
  createProductSchema,
  createWarehouseSchema,
  movementSchema,
  updateProductSchema,
  scanPayloadSchema
} from './inventory.schema';
import {
  createProduct,
  listProducts,
  updateProduct,
  createWarehouse,
  listWarehouses,
  recordMovement,
  getStockSnapshot,
  processScan
} from './inventory.service';

const router = Router();

router.post('/products', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = createProductSchema.parse(req.body);
    const product = await createProduct(payload);
    res.status(201).json(product);
  } catch (error) {
    next(error);
  }
});

router.get('/products', authenticate(['admin', 'manager', 'analyst', 'viewer']), async (_req, res, next) => {
  try {
    const products = await listProducts();
    res.json(products);
  } catch (error) {
    next(error);
  }
});

router.patch('/products/:id', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = updateProductSchema.parse(req.body);
    const product = await updateProduct(req.params.id, payload);
    res.json(product);
  } catch (error) {
    next(error);
  }
});

router.post('/warehouses', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = createWarehouseSchema.parse(req.body);
    const warehouse = await createWarehouse(payload);
    res.status(201).json(warehouse);
  } catch (error) {
    next(error);
  }
});

router.get('/warehouses', authenticate(['admin', 'manager', 'analyst', 'viewer']), async (_req, res, next) => {
  try {
    const warehouses = await listWarehouses();
    res.json(warehouses);
  } catch (error) {
    next(error);
  }
});

router.post('/movements', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = movementSchema.parse(req.body);
    const movement = await recordMovement(payload);
    res.status(201).json(movement);
  } catch (error) {
    next(error);
  }
});

router.post('/scans', authenticate(['admin', 'manager', 'analyst']), async (req, res, next) => {
  try {
    const payload = scanPayloadSchema.parse(req.body);
    if (payload.mode === 'MOVEMENT' && req.auth?.role === 'analyst') {
      res.status(403).json({ message: 'Los analistas no pueden registrar movimientos desde la app.' });
      return;
    }
    const result = await processScan(payload);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/stock', authenticate(['admin', 'manager', 'analyst', 'viewer']), async (_req, res, next) => {
  try {
    const stock = await getStockSnapshot();
    res.json(stock);
  } catch (error) {
    next(error);
  }
});

export default router;
