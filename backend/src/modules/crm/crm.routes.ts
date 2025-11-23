import { Router } from 'express';

import { authenticate } from '../../middleware/auth';
import {
  createCustomerSchema,
  logInteractionSchema,
  updateCustomerSchema
} from './crm.schema';
import {
  createCustomer,
  listCustomers,
  logInteraction,
  updateCustomer,
  listInteractions
} from './crm.service';

const router = Router();

router.post('/customers', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = createCustomerSchema.parse(req.body);
    const customer = await createCustomer(payload);
    res.status(201).json(customer);
  } catch (error) {
    next(error);
  }
});

router.get(
  '/customers',
  authenticate(['admin', 'manager', 'analyst', 'viewer']),
  async (_req, res, next) => {
    try {
      const customers = await listCustomers();
      res.json(customers);
    } catch (error) {
      next(error);
    }
  }
);

router.patch('/customers/:id', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = updateCustomerSchema.parse(req.body);
    const customer = await updateCustomer(req.params.id, payload);
    res.json(customer);
  } catch (error) {
    next(error);
  }
});

router.post('/interactions', authenticate(['admin', 'manager', 'analyst']), async (req, res, next) => {
  try {
    const payload = logInteractionSchema.parse(req.body);
    const interaction = await logInteraction(payload, req.auth?.userId);
    res.status(201).json(interaction);
  } catch (error) {
    next(error);
  }
});

router.get('/interactions', authenticate(['admin', 'manager', 'analyst']), async (req, res, next) => {
  try {
    const interactions = await listInteractions(
      req.query.customerId ? String(req.query.customerId) : undefined
    );
    res.json(interactions);
  } catch (error) {
    next(error);
  }
});

export default router;
