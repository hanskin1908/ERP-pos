import { Router } from 'express';

import { authenticate } from '../../middleware/auth';
import {
  financeSummarySchema,
  ledgerEntrySchema,
  recordPaymentSchema
} from './finance.schema';
import {
  createLedgerEntry,
  getFinanceSummary,
  listLedgerEntries,
  recordPayment
} from './finance.service';

const router = Router();

router.post('/payments', authenticate(['admin', 'manager']), async (req, res, next) => {
  try {
    const payload = recordPaymentSchema.parse(req.body);
    const result = await recordPayment(payload, req.auth?.userId);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/ledger', authenticate(['admin', 'manager', 'analyst']), async (req, res, next) => {
  try {
    const from = req.query.from ? new Date(String(req.query.from)) : undefined;
    const to = req.query.to ? new Date(String(req.query.to)) : undefined;
    const entries = await listLedgerEntries(from, to);
    res.json(entries);
  } catch (error) {
    next(error);
  }
});

router.post('/ledger', authenticate(['admin']), async (req, res, next) => {
  try {
    const payload = ledgerEntrySchema.parse(req.body);
    const entry = await createLedgerEntry(payload, req.auth?.userId);
    res.status(201).json(entry);
  } catch (error) {
    next(error);
  }
});

router.get('/summary', authenticate(['admin', 'manager', 'analyst']), async (req, res, next) => {
  try {
    const payload = financeSummarySchema.parse({
      from: req.query.from,
      to: req.query.to
    });
    const summary = await getFinanceSummary(payload);
    res.json(summary);
  } catch (error) {
    next(error);
  }
});

export default router;
