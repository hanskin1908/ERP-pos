import { z } from 'zod';

export const registerUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  name: z.string().min(1),
  role: z.enum(['admin', 'manager', 'analyst', 'viewer'])
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

export const createRoleDefinitionSchema = z.object({
  name: z
    .string()
    .min(3)
    .max(50)
    .regex(/^[a-z0-9-.]+$/, 'Solo minúsculas, números, punto o guion'),
  label: z.string().min(1).max(80),
  description: z.string().max(200).optional(),
  permissions: z.array(z.string()).optional()
});

export const updateRoleDefinitionSchema = z.object({
  label: z.string().min(1).max(80).optional(),
  description: z.string().max(200).optional(),
  permissions: z.array(z.string()).optional()
});

export const cloneRoleDefinitionSchema = z.object({
  name: z
    .string()
    .min(3)
    .max(50)
    .regex(/^[a-z0-9-.]+$/, 'Solo minúsculas, números, punto o guion'),
  label: z.string().min(1).max(80),
  description: z.string().max(200).optional()
});

export const updateUserRolesSchema = z.object({
  roleIds: z.array(z.string()).default([])
});

export type RegisterUserInput = z.infer<typeof registerUserSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateRoleDefinitionInput = z.infer<typeof createRoleDefinitionSchema>;
export type UpdateRoleDefinitionInput = z.infer<typeof updateRoleDefinitionSchema>;
export type CloneRoleDefinitionInput = z.infer<typeof cloneRoleDefinitionSchema>;
export type UpdateUserRolesInput = z.infer<typeof updateUserRolesSchema>;
