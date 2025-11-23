/// <reference types="vitest" />

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import AdminRolesPage from '../AdminRoles';

const fetchPermissionsCatalog = vi.fn();
const fetchRoleDefinitions = vi.fn();
const fetchUsersWithRoles = vi.fn();
const cloneRoleDefinition = vi.fn();
const createRoleDefinition = vi.fn();
const updateRoleDefinition = vi.fn();
const assignRolesToUser = vi.fn();

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    hasPermission: () => true
  })
}));

vi.mock('../../api/services', () => ({
  fetchPermissionsCatalog: (...args: unknown[]) => fetchPermissionsCatalog(...args),
  fetchRoleDefinitions: (...args: unknown[]) => fetchRoleDefinitions(...args),
  fetchUsersWithRoles: (...args: unknown[]) => fetchUsersWithRoles(...args),
  cloneRoleDefinition: (...args: unknown[]) => cloneRoleDefinition(...args),
  createRoleDefinition: (...args: unknown[]) => createRoleDefinition(...args),
  updateRoleDefinition: (...args: unknown[]) => updateRoleDefinition(...args),
  assignRolesToUser: (...args: unknown[]) => assignRolesToUser(...args)
}));

describe('AdminRolesPage', () => {
  beforeEach(() => {
    fetchPermissionsCatalog.mockResolvedValue([
      { id: 'perm-1', name: 'pos.sessions.open', label: 'Abrir turnos' },
      { id: 'perm-2', name: 'pos.sessions.close', label: 'Cerrar turnos' }
    ]);
    fetchRoleDefinitions.mockResolvedValue([
      {
        id: 'role-1',
        name: 'pos.admin',
        label: 'Administrador POS',
        description: 'Rol base de POS',
        permissions: [
          { id: 'perm-1', name: 'pos.sessions.open', label: 'Abrir turnos' },
          { id: 'perm-2', name: 'pos.sessions.close', label: 'Cerrar turnos' }
        ]
      }
    ]);
    fetchUsersWithRoles.mockResolvedValue([
      {
        id: 'user-1',
        email: 'user@example.com',
        name: 'Usuario Demo',
        role: 'manager',
        createdAt: new Date().toISOString(),
        assignedRoles: [
          {
            id: 'role-1',
            name: 'pos.admin',
            label: 'Administrador POS',
            description: 'Rol base de POS'
          }
        ],
        permissions: ['pos.sessions.open', 'pos.sessions.close']
      }
    ]);
    cloneRoleDefinition.mockResolvedValue({
      id: 'role-2',
      name: 'pos.supervisor.copy',
      label: 'Supervisor POS copia',
      description: 'Rol clonado',
      permissions: [
        { id: 'perm-1', name: 'pos.sessions.open', label: 'Abrir turnos' },
        { id: 'perm-2', name: 'pos.sessions.close', label: 'Cerrar turnos' }
      ]
    });

    createRoleDefinition.mockResolvedValue(null);
    updateRoleDefinition.mockResolvedValue(null);
    assignRolesToUser.mockResolvedValue({
      roles: [],
      permissions: []
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('clones the selected role when prompts and confirmation are accepted', async () => {
    render(<AdminRolesPage />);

    const selectButton = await screen.findByRole('button', {
      name: /administrador pos/i
    });
    await userEvent.click(selectButton);
    await screen.findByRole('heading', { name: /editar rol/i });

    const promptSpy = vi.spyOn(window, 'prompt');
    promptSpy.mockImplementation((message) => {
      if (message?.includes('Identificador')) {
        return 'pos.supervisor.copy';
      }
      if (message?.includes('Etiqueta')) {
        return 'Supervisor POS copia';
      }
      if (message?.includes('Descripcion')) {
        return 'Rol clonado';
      }
      return null;
    });
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);

    const cloneButton = await screen.findByRole('button', { name: /clonar rol/i });
    await userEvent.click(cloneButton);

    await waitFor(() =>
      expect(cloneRoleDefinition).toHaveBeenCalledWith('role-1', {
        name: 'pos.supervisor.copy',
        label: 'Supervisor POS copia',
        description: 'Rol clonado'
      })
    );

    expect(promptSpy).toHaveBeenCalledTimes(3);
    expect(confirmSpy).toHaveBeenCalled();

    promptSpy.mockRestore();
    confirmSpy.mockRestore();
  });
});
