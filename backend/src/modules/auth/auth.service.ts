import type { Prisma } from '@prisma/client';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

import env from '../../config/env';
import logger from '../../config/logger';
import { prisma } from '../../shared/prisma';
import {
  assignRolesToUser,
  ensureUserBaseRoleAssignment,
  getUserAuthorizationProfile,
  recordSecurityEvent,
  listSecurityAlerts as listSecurityAlertsStore,
  acknowledgeSecurityAlert as acknowledgeSecurityAlertStore
} from '../../shared/permissions';
import type {
  CreateRoleDefinitionInput,
  CloneRoleDefinitionInput,
  LoginInput,
  RegisterUserInput,
  UpdateRoleDefinitionInput,
  UpdateUserRolesInput
} from './auth.schema';

const SALT_ROUNDS = 10;

export const createUser = async (input: RegisterUserInput) => {
  const existing = await prisma.user.findUnique({
    where: { email: input.email }
  });

  if (existing) {
    const error = new Error('Email already registered');
    (error as Error & { status?: number }).status = 409;
    throw error;
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      name: input.name,
      role: input.role
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      createdAt: true
    }
  });

  await ensureUserBaseRoleAssignment(user.id, input.role);

  logger.info({ userId: user.id }, 'User created');

  return user;
};

export const login = async (input: LoginInput) => {
  const user = await prisma.user.findUnique({
    where: { email: input.email }
  });

  if (!user) {
    await recordSecurityEvent({
      email: input.email,
      action: 'auth.login',
      outcome: 'DENIED',
      message: 'Intento de inicio de sesion con correo desconocido'
    });

    const error = new Error('Invalid credentials');
    (error as Error & { status?: number }).status = 401;
    throw error;
  }

  const match = await bcrypt.compare(input.password, user.passwordHash);

  if (!match) {
    await recordSecurityEvent({
      userId: user.id,
      email: user.email,
      action: 'auth.login',
      outcome: 'DENIED',
      message: 'Intento de inicio de sesion con contrasena incorrecta'
    });

    const error = new Error('Invalid credentials');
    (error as Error & { status?: number }).status = 401;
    throw error;
  }

  const authorization = await getUserAuthorizationProfile(user.id);
  const payload = {
    userId: user.id,
    role: user.role,
    email: user.email,
    permissions: authorization.permissions,
    roles: authorization.assignedRoles.map((role) => role.name)
  };

  const token = jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: '12h'
  });

  return {
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      createdAt: user.createdAt,
      permissions: authorization.permissions,
      roles: authorization.assignedRoles
    }
  };
};

export const getProfile = async (userId: string) => {
  const authorization = await getUserAuthorizationProfile(userId);
  const { user } = authorization;

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    createdAt: user.createdAt,
    permissions: authorization.permissions,
    roles: authorization.assignedRoles
  };
};

export const listPermissions = () => {
  return prisma.permission.findMany({
    orderBy: { name: 'asc' }
  });
};

const mapRole = (role: {
  id: string;
  name: string;
  label: string;
  description: string | null;
  permissions: Array<{
    granted: boolean;
    permission: {
      id: string;
      name: string;
      label: string;
      description: string | null;
    };
  }>;
}) => ({
  id: role.id,
  name: role.name,
  label: role.label,
  description: role.description ?? undefined,
  permissions: role.permissions
    .filter((item) => item.granted)
    .map((item) => ({
      id: item.permission.id,
      name: item.permission.name,
      label: item.permission.label,
      description: item.permission.description ?? undefined
    }))
});

const getRoleWithPermissions = async (roleId: string) => {
  const role = await prisma.roleDefinition.findUnique({
    where: { id: roleId },
    include: {
      permissions: {
        include: {
          permission: true
        }
      }
    }
  });

  if (!role) {
    const error = new Error('Role not found');
    (error as Error & { status?: number }).status = 404;
    throw error;
  }

  return mapRole(role);
};

export const listRolesWithPermissions = async () => {
  const roles = await prisma.roleDefinition.findMany({
    orderBy: { name: 'asc' },
    include: {
      permissions: {
        include: {
          permission: true
        }
      }
    }
  });

  return roles.map(mapRole);
};

const resolvePermissionIds = async (
  tx: Prisma.TransactionClient,
  permissionNames: string[]
) => {
  if (permissionNames.length === 0) {
    return [];
  }

  const permissions = await tx.permission.findMany({
    where: {
      name: {
        in: permissionNames
      }
    }
  });

  const foundNames = new Set(permissions.map((permission) => permission.name));
  const missing = permissionNames.filter((name) => !foundNames.has(name));
  if (missing.length > 0) {
    const error = new Error(`Permissions not found: ${missing.join(', ')}`);
    (error as Error & { status?: number }).status = 400;
    throw error;
  }

  return permissions.map((permission) => permission.id);
};

export const createRoleDefinition = async (input: CreateRoleDefinitionInput) => {
  return prisma.$transaction(async (tx) => {
    const role = await tx.roleDefinition.create({
      data: {
        name: input.name,
        label: input.label,
        description: input.description
      }
    });

    if (input.permissions?.length) {
      const permissionIds = await resolvePermissionIds(tx, input.permissions);
      if (permissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: permissionIds.map((permissionId) => ({
            roleId: role.id,
            permissionId
          })),
          skipDuplicates: true
        });
      }
    }

    return getRoleWithPermissions(role.id);
  });
};

export const cloneRoleDefinition = async (
  sourceRoleId: string,
  input: CloneRoleDefinitionInput
) => {
  return prisma.$transaction(async (tx) => {
    const source = await tx.roleDefinition.findUnique({
      where: { id: sourceRoleId },
      include: {
        permissions: true
      }
    });

    if (!source) {
      const error = new Error('Role definition not found');
      (error as Error & { status?: number }).status = 404;
      throw error;
    }

    const duplicate = await tx.roleDefinition.findFirst({
      where: {
        name: input.name
      },
      select: { id: true }
    });

    if (duplicate) {
      const error = new Error('Role definition name already exists');
      (error as Error & { status?: number }).status = 409;
      throw error;
    }

    const role = await tx.roleDefinition.create({
      data: {
        name: input.name,
        label: input.label,
        description: input.description ?? source.description ?? null
      }
    });

    const grantedPermissionIds = source.permissions
      .filter((permission) => permission.granted)
      .map((permission) => permission.permissionId);

    if (grantedPermissionIds.length > 0) {
      await tx.rolePermission.createMany({
        data: grantedPermissionIds.map((permissionId) => ({
          roleId: role.id,
          permissionId
        })),
        skipDuplicates: true
      });
    }

    return getRoleWithPermissions(role.id);
  });
};

export const listSecurityAlerts = async (includeAcknowledged = false) => {
  return listSecurityAlertsStore({ includeAcknowledged });
};

export const acknowledgeSecurityAlert = async (alertId: string) => {
  return acknowledgeSecurityAlertStore(alertId);
};
export const updateRoleDefinition = async (
  roleId: string,
  input: UpdateRoleDefinitionInput
) => {
  return prisma.$transaction(async (tx) => {
    const role = await tx.roleDefinition.update({
      where: { id: roleId },
      data: {
        label: input.label,
        description: input.description
      }
    });

    if (input.permissions) {
      const permissionIds = await resolvePermissionIds(tx, input.permissions);

      await tx.rolePermission.deleteMany({
        where: {
          roleId: role.id,
          permissionId: {
            notIn: permissionIds
          }
        }
      });

      if (permissionIds.length > 0) {
        await tx.rolePermission.createMany({
          data: permissionIds.map((permissionId) => ({
            roleId: role.id,
            permissionId
          })),
          skipDuplicates: true
        });
      }
    }

    return getRoleWithPermissions(role.id);
  });
};

export const listUsersWithRoles = async () => {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      createdAt: true,
      roles: {
        include: {
          role: {
            select: {
              id: true,
              name: true,
              label: true
            }
          }
        }
      }
    }
  });

  return Promise.all(
    users.map(async (user) => {
      const authorization = await getUserAuthorizationProfile(user.id);
      return {
        id: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        createdAt: user.createdAt,
        assignedRoles: user.roles.map((item) => ({
          id: item.role.id,
          name: item.role.name,
          label: item.role.label
        })),
        permissions: authorization.permissions
      };
    })
  );
};

export const updateUserRoles = async (userId: string, input: UpdateUserRolesInput) => {
  await assignRolesToUser(userId, input.roleIds);
  return getUserAuthorizationProfile(userId);
};
