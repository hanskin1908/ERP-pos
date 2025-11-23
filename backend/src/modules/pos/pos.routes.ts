import { Router } from 'express';

import { authenticate } from '../../middleware/auth';
import {
  cancelDraftSchema,
  closeSessionSchema,
  createDraftSchema,
  createPreSaleSchema,
  createReturnSchema,
  createSaleSchema,
  createTerminalSchema,
  forceCloseSessionSchema,
  listDraftsQuerySchema,
  listPreSalesQuerySchema,
  listReturnsQuerySchema,
  listSalesQuerySchema,
  listSessionsQuerySchema,
  openSessionSchema,
  reopenSessionSchema,
  updateTerminalSchema
} from './pos.schema';
import {
  cancelDraft,
  closeSession,
  createDraft,
  createPreSale,
  createReturn,
  createSale,
  createTerminal,
  forceCloseSession,
  getDraftById,
  getSaleById,
  listDrafts,
  listPreSales,
  listReturns,
  listSales,
  listSessions,
  listTerminals,
  openSession,
  reopenSession,
  updateTerminal
} from './pos.service';

const router = Router();

router.get(
  '/terminals',
  authenticate({
    roles: ['admin', 'manager', 'analyst', 'viewer'],
    permissions: ['pos.terminals.read']
  }),
  async (_req, res, next) => {
    try {
      const terminals = await listTerminals();
      res.json(terminals);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/terminals',
  authenticate({
    roles: ['admin', 'manager'],
    permissions: ['pos.terminals.manage']
  }),
  async (req, res, next) => {
    try {
      const payload = createTerminalSchema.parse(req.body);
      const terminal = await createTerminal(payload);
      res.status(201).json(terminal);
    } catch (error) {
      next(error);
    }
  }
);

router.patch(
  '/terminals/:id',
  authenticate({
    roles: ['admin', 'manager'],
    permissions: ['pos.terminals.manage']
  }),
  async (req, res, next) => {
    try {
      const payload = updateTerminalSchema.parse(req.body);
      const terminal = await updateTerminal(req.params.id, payload);
      res.json(terminal);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/drafts',
  authenticate({
    roles: ['admin', 'manager', 'analyst', 'viewer'],
    permissions: ['pos.drafts.manage']
  }),
  async (req, res, next) => {
    try {
      const filters = listDraftsQuerySchema.parse(req.query);
      const drafts = await listDrafts(filters);
      res.json(drafts);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/drafts/:id',
  authenticate({
    roles: ['admin', 'manager', 'analyst', 'viewer'],
    permissions: ['pos.drafts.manage']
  }),
  async (req, res, next) => {
    try {
      const draft = await getDraftById(req.params.id);
      res.json(draft);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/drafts',
  authenticate({
    roles: ['admin', 'manager', 'analyst'],
    permissions: ['pos.drafts.manage']
  }),
  async (req, res, next) => {
    try {
      const payload = createDraftSchema.parse(req.body);
      const draft = await createDraft(payload, req.auth?.userId);
      res.status(201).json(draft);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/drafts/:id/cancel',
  authenticate({
    roles: ['admin', 'manager'],
    permissions: ['pos.drafts.manage']
  }),
  async (req, res, next) => {
    try {
      cancelDraftSchema.parse(req.params);
      const draft = await cancelDraft(req.params.id);
      res.json(draft);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/sessions',
  authenticate({
    roles: ['admin', 'manager', 'analyst', 'viewer'],
    permissions: ['pos.sessions.read']
  }),
  async (req, res, next) => {
    try {
      const filters = listSessionsQuerySchema.parse(req.query);
      const sessions = await listSessions(filters);
      res.json(sessions);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/sessions',
  authenticate({
    roles: ['admin', 'manager', 'analyst'],
    permissions: ['pos.sessions.open']
  }),
  async (req, res, next) => {
    try {
      const payload = openSessionSchema.parse(req.body);
      const session = await openSession(payload, req.auth!.userId);
      res.status(201).json(session);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/sessions/:id/close',
  authenticate({
    roles: ['admin', 'manager', 'analyst'],
    permissions: ['pos.sessions.close']
  }),
  async (req, res, next) => {
    try {
      const payload = closeSessionSchema.parse(req.body);
      const session = await closeSession(req.params.id, payload, req.auth!.userId);
      res.json(session);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/sessions/:id/force-close',
  authenticate({
    roles: ['admin', 'manager'],
    permissions: ['pos.sessions.override']
  }),
  async (req, res, next) => {
    try {
      const payload = forceCloseSessionSchema.parse(req.body);
      const session = await forceCloseSession(req.params.id, payload, req.auth!.userId);
      res.json(session);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/sessions/:id/reopen',
  authenticate({
    roles: ['admin', 'manager'],
    permissions: ['pos.sessions.override']
  }),
  async (req, res, next) => {
    try {
      const payload = reopenSessionSchema.parse(req.body);
      const session = await reopenSession(req.params.id, payload, req.auth!.userId);
      res.json(session);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/sales',
  authenticate({
    roles: ['admin', 'manager', 'analyst', 'viewer'],
    permissions: ['pos.sales.read']
  }),
  async (req, res, next) => {
    try {
      const filters = listSalesQuerySchema.parse(req.query);
      const sales = await listSales(filters);
      res.json(sales);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/pre-sales',
  authenticate({
    roles: ['admin', 'manager', 'analyst', 'viewer'],
    permissions: ['pos.preSales.read']
  }),
  async (req, res, next) => {
    try {
      const filters = listPreSalesQuerySchema.parse(req.query);
      const preSales = await listPreSales(filters);
      res.json(preSales);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/pre-sales',
  authenticate({
    roles: ['admin', 'manager', 'analyst'],
    permissions: ['pos.preSales.manage']
  }),
  async (req, res, next) => {
    try {
      const payload = createPreSaleSchema.parse(req.body);
      const preSale = await createPreSale(payload, req.auth?.userId);
      res.status(201).json(preSale);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/sales/:id',
  authenticate({
    roles: ['admin', 'manager', 'analyst', 'viewer'],
    permissions: ['pos.sales.retrieve']
  }),
  async (req, res, next) => {
    try {
      const allowClosed =
        req.auth?.role === 'admin' ||
        req.auth?.roles?.includes('admin') ||
        req.auth?.permissions?.includes('pos.sessions.override');
      const requestedIncludeClosed = req.query.includeClosed === 'true';
      if (requestedIncludeClosed && !allowClosed) {
        res.status(403).json({ message: 'Insufficient permissions', missing: ['pos.sessions.override'] });
        return;
      }
      const sale = await getSaleById(req.params.id, { includeClosed: allowClosed || requestedIncludeClosed });
      res.json(sale);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/sales',
  authenticate({
    roles: ['admin', 'manager', 'analyst'],
    permissions: ['pos.sales.create']
  }),
  async (req, res, next) => {
    try {
      const payload = createSaleSchema.parse(req.body);
      const sale = await createSale(payload, req.auth!.userId);
      res.status(201).json(sale);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/returns',
  authenticate({
    roles: ['admin', 'manager', 'analyst', 'viewer'],
    permissions: ['pos.sales.read']
  }),
  async (req, res, next) => {
    try {
      const filters = listReturnsQuerySchema.parse(req.query);
      const returns = await listReturns(filters);
      res.json(returns);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/returns',
  authenticate({
    roles: ['admin', 'manager', 'analyst'],
    permissions: ['pos.sales.create']
  }),
  async (req, res, next) => {
    try {
      const payload = createReturnSchema.parse(req.body);
      const posReturn = await createReturn(payload, req.auth!.userId);
      res.status(201).json(posReturn);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
