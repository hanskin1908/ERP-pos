import { Router } from 'express';

import { authenticate } from '../../middleware/auth';
import { prisma } from '../../shared/prisma';
import {
  createRoleDefinition,
  createUser,
  getProfile,
  listPermissions,
  listRolesWithPermissions,
  listSecurityAlerts,
  listUsersWithRoles,
  login,
  updateRoleDefinition,
  updateUserRoles,
  acknowledgeSecurityAlert,
  cloneRoleDefinition
} from './auth.service';
import {
  createRoleDefinitionSchema,
  loginSchema,
  registerUserSchema,
  updateRoleDefinitionSchema,
  updateUserRolesSchema,
  cloneRoleDefinitionSchema
} from './auth.schema';

const router = Router();

router.post(
  '/register',
  authenticate({ roles: ['admin'], permissions: ['rbac.manage'] }),
  async (req, res, next) => {
    try {
      const payload = registerUserSchema.parse(req.body);
      const user = await createUser(payload);
      res.status(201).json(user);
    } catch (error) {
      next(error);
    }
  }
);

router.post('/bootstrap', async (req, res, next) => {
  try {
    const existingUsers = await prisma.user.count();
    if (existingUsers > 0) {
      res.status(403).json({ message: 'Bootstrap disabled after first user creation' });
      return;
    }
    const payload = registerUserSchema.parse(req.body);
    const user = await createUser({ ...payload, role: 'admin' });
    res.status(201).json(user);
  } catch (error) {
    next(error);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const payload = loginSchema.parse(req.body);
    const result = await login(payload);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.get('/me', authenticate(), async (req, res, next) => {
  try {
    if (!req.auth) {
      res.status(401).json({ message: 'Unauthorized' });
      return;
    }

    const profile = await getProfile(req.auth.userId);
    res.json(profile);
  } catch (error) {
    next(error);
  }
});

router.get(
  '/permissions',
  authenticate({ roles: ['admin'], permissions: ['rbac.manage'] }),
  async (_req, res, next) => {
    try {
      const permissions = await listPermissions();
      res.json(permissions);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/roles',
  authenticate({ roles: ['admin'], permissions: ['rbac.manage'] }),
  async (_req, res, next) => {
    try {
      const roles = await listRolesWithPermissions();
      res.json(roles);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/roles',
  authenticate({ roles: ['admin'], permissions: ['rbac.manage'] }),
  async (req, res, next) => {
    try {
      const payload = createRoleDefinitionSchema.parse(req.body);
      const role = await createRoleDefinition(payload);
      res.status(201).json(role);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/roles/:id/clone',
  authenticate({ roles: ['admin'], permissions: ['rbac.manage'] }),
  async (req, res, next) => {
    try {
      const payload = cloneRoleDefinitionSchema.parse(req.body);
      const role = await cloneRoleDefinition(req.params.id, payload);
      res.status(201).json(role);
    } catch (error) {
      next(error);
    }
  }
);

router.put(
  '/roles/:id',
  authenticate({ roles: ['admin'], permissions: ['rbac.manage'] }),
  async (req, res, next) => {
    try {
      const payload = updateRoleDefinitionSchema.parse(req.body);
      const role = await updateRoleDefinition(req.params.id, payload);
      res.json(role);
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/users',
  authenticate({ roles: ['admin'], permissions: ['rbac.manage'] }),
  async (_req, res, next) => {
    try {
      const users = await listUsersWithRoles();
      res.json(users);
    } catch (error) {
      next(error);
    }
  }
);

router.put(
  '/users/:id/roles',
  authenticate({ roles: ['admin'], permissions: ['rbac.manage'] }),
  async (req, res, next) => {
    try {
      const payload = updateUserRolesSchema.parse(req.body);
      const result = await updateUserRoles(req.params.id, payload);
      res.json({
        userId: result.user.id,
        permissions: result.permissions,
        roles: result.assignedRoles
      });
    } catch (error) {
      next(error);
    }
  }
);

router.get(
  '/security/alerts',
  authenticate({ roles: ['admin', 'manager'], permissions: ['security.alerts.view'] }),
  async (req, res, next) => {
    try {
      const includeAcknowledged = req.query.includeAcknowledged === 'true';
      const alerts = await listSecurityAlerts(includeAcknowledged);
      res.json(alerts);
    } catch (error) {
      next(error);
    }
  }
);

router.post(
  '/security/alerts/:id/acknowledge',
  authenticate({ roles: ['admin', 'manager'], permissions: ['security.alerts.view'] }),
  async (req, res, next) => {
    try {
      const alert = await acknowledgeSecurityAlert(req.params.id);
      res.json(alert);
    } catch (error) {
      next(error);
    }
  }
);

export default router;
