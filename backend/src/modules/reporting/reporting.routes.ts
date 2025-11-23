import { Router } from 'express';

import { authenticate } from '../../middleware/auth';
import { rangeSchema } from './reporting.schema';
import {
  customerLifetimeValue,
  getDashboardMetrics,
  salesVsPurchases
} from './reporting.service';

const router = Router();

router.get('/dashboard', authenticate(['admin', 'manager', 'analyst']), async (req, res, next) => {
  try {
    const payload = rangeSchema.parse({
      from: req.query.from,
      to: req.query.to
    });
    const metrics = await getDashboardMetrics(payload);
    res.json(metrics);
  } catch (error) {
    next(error);
  }
});

router.get('/sales-vs-purchases', authenticate(['admin', 'manager', 'analyst']), async (req, res, next) => {
  try {
    const payload = rangeSchema.parse({
      from: req.query.from,
      to: req.query.to
    });
    const data = await salesVsPurchases(payload);
    res.json(data);
  } catch (error) {
    next(error);
  }
});

router.get(
  '/lifetime-value/:customerId',
  authenticate(['admin', 'manager', 'analyst']),
  async (req, res, next) => {
    try {
      const value = await customerLifetimeValue(req.params.customerId);
      res.json({ customerId: req.params.customerId, lifetimeValue: value });
    } catch (error) {
      next(error);
    }
  }
);

export default router;
