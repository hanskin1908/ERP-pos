import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';

import env from '../config/env';
import logger from '../config/logger';
import { recordSecurityEvent } from '../shared/permissions';

export interface AuthPayload {
  userId: string;
  role: 'admin' | 'manager' | 'analyst' | 'viewer';
  email: string;
  roles?: string[];
  permissions: string[];
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthPayload;
  }
}

interface AuthenticateOptions {
  roles?: AuthPayload['role'][];
  permissions?: string[];
}

const resolveOptions = (
  options?: AuthenticateOptions | AuthPayload['role'][]
): AuthenticateOptions => {
  if (!options) {
    return {};
  }
  if (Array.isArray(options)) {
    return { roles: options };
  }
  return options;
};

const buildActionKey = (req: Request) => `${req.method} ${req.baseUrl}${req.path}`;

export const authenticate =
  (options?: AuthenticateOptions | AuthPayload['role'][]) =>
  async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const { roles = [], permissions = [] } = resolveOptions(options);

    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) {
      res.status(401).json({ message: 'Authorization token missing' });
      return;
    }

    const token = header.slice(7);

    try {
      const payload = jwt.verify(token, env.JWT_SECRET) as AuthPayload;
      payload.permissions = Array.isArray(payload.permissions) ? payload.permissions : [];
      payload.roles = Array.isArray(payload.roles) ? payload.roles : [];

      const bodyTerminalId =
        req.body && typeof (req.body as Record<string, unknown>).terminalId === 'string'
          ? (req.body as Record<string, string>).terminalId
          : undefined;
      const queryTerminalId =
        typeof req.query?.terminalId === 'string' ? (req.query.terminalId as string) : undefined;
      const terminalId = bodyTerminalId ?? queryTerminalId;

      if (roles.length > 0 && !roles.includes(payload.role)) {
        await recordSecurityEvent({
          userId: payload.userId,
          email: payload.email,
          terminalId,
          action: `role-deny:${buildActionKey(req)}`,
          outcome: 'DENIED',
          message: `Role ${payload.role} lacks access`
        });
        res.status(403).json({ message: 'Insufficient role permissions' });
        return;
      }

      if (permissions.length > 0) {
        const missing = permissions.filter((permission) => !payload.permissions.includes(permission));
        if (missing.length > 0) {
          await recordSecurityEvent({
            userId: payload.userId,
            email: payload.email,
            terminalId,
            action: `permission-deny:${buildActionKey(req)}`,
            outcome: 'DENIED',
            message: `Missing permissions: ${missing.join(', ')}`
          });
          res.status(403).json({ message: 'Insufficient permissions', missing });
          return;
        }
      }

      req.auth = payload;
      next();
    } catch (error) {
      logger.warn({ error }, 'Failed to authenticate request');
      res.status(401).json({ message: 'Invalid or expired token' });
    }
  };

export const requirePermissions = (permissionList: string[]) =>
  authenticate({ permissions: permissionList });
