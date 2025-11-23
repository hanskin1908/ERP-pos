import { Router } from 'express';

import authRoutes from './auth/auth.routes';
import inventoryRoutes from './inventory/inventory.routes';
import salesRoutes from './sales/sales.routes';
import procurementRoutes from './procurement/procurement.routes';
import financeRoutes from './finance/finance.routes';
import crmRoutes from './crm/crm.routes';
import reportingRoutes from './reporting/reporting.routes';
import posRoutes from './pos/pos.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/inventory', inventoryRoutes);
router.use('/sales', salesRoutes);
router.use('/procurement', procurementRoutes);
router.use('/finance', financeRoutes);
router.use('/crm', crmRoutes);
router.use('/reporting', reportingRoutes);
router.use('/pos', posRoutes);

export default router;
