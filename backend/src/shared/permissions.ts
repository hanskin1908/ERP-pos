import type { Prisma } from '@prisma/client';

import env from '../config/env';
import logger from '../config/logger';
import { prisma } from './prisma';

export interface PermissionDefinition {
  name: string;
  label: string;
  description?: string;
}

export const PERMISSION_DEFINITIONS: PermissionDefinition[] = [
  {
    name: 'pos.terminals.read',
    label: 'POS – Ver terminales',
    description: 'Consultar terminales, turnos y estado general.'
  },
  {
    name: 'pos.terminals.manage',
    label: 'POS – Administrar terminales',
    description: 'Crear, editar y desactivar terminales.'
  },
  {
    name: 'pos.sessions.read',
    label: 'POS – Ver sesiones',
    description: 'Listar turnos activos y cerrados.'
  },
  {
    name: 'pos.sessions.open',
    label: 'POS – Abrir turnos',
    description: 'Iniciar turno en una terminal.'
  },
  {
    name: 'pos.sessions.close',
    label: 'POS - Cerrar turnos',
    description: 'Cerrar turnos y registrar arqueos.'
  },
  {
    name: 'pos.sessions.override',
    label: 'POS - Forzar o reabrir turnos',
    description: 'Permite forzar cierre o reabrir turnos existentes.'
  },
  {
    name: 'pos.drafts.manage',
    label: 'POS – Gestionar borradores',
    description: 'Crear y cancelar borradores de venta.'
  },
  {
    name: 'pos.sales.read',
    label: 'POS – Ver ventas',
    description: 'Consultar historial de ventas POS.'
  },
  {
    name: 'pos.sales.create',
    label: 'POS – Registrar ventas',
    description: 'Crear ventas y tickets desde el POS.'
  },
  {
    name: 'pos.sales.retrieve',
    label: 'POS – Consultar ventas específicas',
    description: 'Consultar detalles de venta por folio.'
  },
  {
    name: 'pos.preSales.read',
    label: 'POS – Ver preventas',
    description: 'Listar preventas vinculadas al POS.'
  },
  {
    name: 'pos.preSales.manage',
    label: 'POS – Gestionar preventas',
    description: 'Crear preventas desde el POS.'
  },
  {
    name: 'pos.reports.read',
    label: 'POS – Ver reportes',
    description: 'Acceder a reportes operativos del POS.'
  },
  {
    name: 'security.alerts.view',
    label: 'Alertas de seguridad',
    description: 'Consultar y reconocer alertas generadas por el sistema.'
  },
  {
    name: 'rbac.manage',
    label: 'Administrar roles y permisos',
    description: 'Crear roles, asignar permisos y gestionar accesos.'
  }
];

type BaseRole = 'admin' | 'manager' | 'analyst' | 'viewer';

export const DEFAULT_ROLE_ASSIGNMENTS: Record<
  BaseRole,
  { label: string; description?: string; permissions: string[] }
> = {
  admin: {
    label: 'Administrador',
    description: 'Acceso total y administración del sistema.',
    permissions: PERMISSION_DEFINITIONS.map((permission) => permission.name)
  },
  manager: {
    label: 'Gerente de tienda',
    description: 'Gestiona operaciones de POS y terminales.',
    permissions: [
      'pos.terminals.read',
      'pos.terminals.manage',
      'pos.sessions.read',
      'pos.sessions.open',
      'pos.sessions.close',
      'pos.sessions.override',
      'pos.drafts.manage',
      'pos.sales.read',
      'pos.sales.create',
      'pos.sales.retrieve',
      'pos.preSales.read',
      'pos.preSales.manage',
      'pos.reports.read',
      'security.alerts.view'
    ]
  },
  analyst: {
    label: 'Analista POS',
    description: 'Consulta ventas y apoya con preventas.',
    permissions: [
      'pos.terminals.read',
      'pos.sessions.read',
      'pos.drafts.manage',
      'pos.sales.read',
      'pos.sales.retrieve',
      'pos.preSales.read',
      'pos.reports.read'
    ]
  },
  viewer: {
    label: 'Consulta POS',
    description: 'Solo lectura de información del POS.',
    permissions: [
      'pos.terminals.read',
      'pos.sessions.read',
      'pos.sales.read',
      'pos.sales.retrieve',
      'pos.preSales.read',
      'pos.reports.read'
    ]
  }
};

const ALERT_THRESHOLD = 5;
const ALERT_WINDOW_MINUTES = 10;

const resolvePermissionMap = async (tx: Prisma.TransactionClient) => {
  const records = await Promise.all(
    PERMISSION_DEFINITIONS.map((definition) =>
      tx.permission.upsert({
        where: { name: definition.name },
        create: {
          name: definition.name,
          label: definition.label,
          description: definition.description ?? null
        },
        update: {
          label: definition.label,
          description: definition.description ?? null
        }
      })
    )
  );

  return new Map(records.map((record) => [record.name, record]));
};

export const synchronizeAuthorization = async () => {
  await prisma.$transaction(async (tx) => {
    const permissionMap = await resolvePermissionMap(tx);

    for (const [roleName, config] of Object.entries(DEFAULT_ROLE_ASSIGNMENTS)) {
      const role = await tx.roleDefinition.upsert({
        where: { name: roleName },
        create: {
          name: roleName,
          label: config.label,
          description: config.description
        },
        update: {
          label: config.label,
          description: config.description
        }
      });

      const desiredPermissionIds = config.permissions
        .map((permissionName) => permissionMap.get(permissionName)?.id)
        .filter((value): value is string => Boolean(value));

      await tx.rolePermission.deleteMany({
        where: {
          roleId: role.id,
          permissionId: {
            notIn: desiredPermissionIds
          }
        }
      });

      if (desiredPermissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: desiredPermissionIds.map((permissionId) => ({
            roleId: role.id,
            permissionId
          })),
          skipDuplicates: true
        });
      }
    }
  });
};

export const assignRolesToUser = async (userId: string, roleIds: string[]) => {
  await prisma.$transaction(async (tx) => {
    await tx.userRole.deleteMany({
      where: {
        userId,
        roleId: {
          notIn: roleIds
        }
      }
    });

    if (roleIds.length > 0) {
      await tx.userRole.createMany({
        data: roleIds.map((roleId) => ({ userId, roleId })),
        skipDuplicates: true
      });
    }
  });
};

export const ensureUserBaseRoleAssignment = async (userId: string, baseRole: BaseRole) => {
  const role = await prisma.roleDefinition.findUnique({
    where: { name: baseRole }
  });

  if (!role) {
    logger.warn({ baseRole }, 'Base role definition missing when assigning user');
    return;
  }

  await prisma.userRole.upsert({
    where: {
      userId_roleId: {
        userId,
        roleId: role.id
      }
    },
    create: {
      userId,
      roleId: role.id
    },
    update: {}
  });
};

export const getUserAuthorizationProfile = async (userId: string) => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      roles: {
        include: {
          role: {
            include: {
              permissions: {
                include: {
                  permission: true
                }
              }
            }
          }
        }
      }
    }
  });

  if (!user) {
    const error = new Error('User not found');
    (error as Error & { status?: number }).status = 404;
    throw error;
  }

  const permissionSet = new Set<string>();
  const assignedRoles = user.roles.map((item) => ({
    id: item.role.id,
    name: item.role.name,
    label: item.role.label,
    description: item.role.description ?? undefined
  }));

  for (const assignment of user.roles) {
    for (const permission of assignment.role.permissions) {
      if (permission.granted) {
        permissionSet.add(permission.permission.name);
      }
    }
  }

  const defaults = DEFAULT_ROLE_ASSIGNMENTS[user.role as BaseRole];
  if (defaults) {
    defaults.permissions.forEach((permission) => permissionSet.add(permission));
  }

  return {
    user,
    assignedRoles,
    permissions: Array.from(permissionSet).sort()
  };
};

export interface SecurityEventInput {
  userId?: string;
  email?: string;
  terminalId?: string;
  action: string;
  outcome: 'DENIED' | 'GRANTED';
  message?: string;
  metadata?: Prisma.JsonValue;
}

export const recordSecurityEvent = async (input: SecurityEventInput) => {
  const event = await prisma.securityEvent.create({
    data: {
      userId: input.userId ?? null,
      email: input.email ?? null,
      terminalId: input.terminalId ?? null,
      action: input.action,
      outcome: input.outcome,
      message: input.message ?? null,
      metadata: (input.metadata as unknown as Prisma.InputJsonValue | undefined)
    }
  });

  if (input.outcome === 'DENIED' && input.userId) {
    const windowStart = new Date(Date.now() - ALERT_WINDOW_MINUTES * 60 * 1000);
    const recentAttempts = await prisma.securityEvent.count({
      where: {
        userId: input.userId,
        outcome: 'DENIED',
        action: input.action,
        createdAt: {
          gte: windowStart
        }
      }
    });

    if (recentAttempts >= ALERT_THRESHOLD) {
      logger.warn(
        {
          userId: input.userId,
          email: input.email,
          action: input.action,
          recentAttempts,
          windowMinutes: ALERT_WINDOW_MINUTES
        },
        'Multiple denied authorization attempts detected'
      );

      if (recentAttempts === ALERT_THRESHOLD) {
        const alertMetadata: Record<string, unknown> = {
          terminalId: input.terminalId ?? null,
          originalMetadata: input.metadata ?? null
        };

        const alert = await prisma.securityAlert.create({
          data: {
            userId: input.userId,
            email: input.email ?? null,
            action: input.action,
            recentAttempts,
            windowMinutes: ALERT_WINDOW_MINUTES,
            severity: 'HIGH',
            message: input.message ?? 'Intentos de acceso denegados detectados',
            metadata: alertMetadata as unknown as Prisma.InputJsonValue
          }
        });

        if (env.SECURITY_ALERT_WEBHOOK_URL) {
          try {
            await fetch(env.SECURITY_ALERT_WEBHOOK_URL, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                type: 'security.alert',
                alertId: alert.id,
                action: input.action,
                userId: input.userId,
                email: input.email ?? null,
                terminalId: input.terminalId ?? null,
                attempts: recentAttempts,
                windowMinutes: ALERT_WINDOW_MINUTES,
                generatedAt: alert.createdAt
              })
            });
          } catch (error) {
            logger.warn({ alertId: alert.id, error }, 'Failed to emit security alert webhook');
          }
        }
      }
    }
  }

  return event;
};

export const listSecurityAlerts = async (options?: { includeAcknowledged?: boolean; limit?: number }) => {
  const take = options?.limit ?? 50;
  const where = options?.includeAcknowledged
    ? {}
    : ({ acknowledgedAt: null } as Prisma.SecurityAlertWhereInput);

  return prisma.securityAlert.findMany({
    where,
    orderBy: { createdAt: 'desc' },
    take
  });
};

export const acknowledgeSecurityAlert = async (alertId: string) => {
  return prisma.securityAlert.update({
    where: { id: alertId },
    data: { acknowledgedAt: new Date() }
  });
};
