import { FormEvent, useEffect, useMemo, useState } from 'react';

import {
  assignRolesToUser,
  cloneRoleDefinition,
  createRoleDefinition,
  fetchPermissionsCatalog,
  fetchRoleDefinitions,
  fetchUsersWithRoles,
  updateRoleDefinition,
  type PermissionDefinition,
  type RoleDefinition,
  type RoleSummary,
  type UserAuthorizationSummary
} from '../api/services';
import { useAuth } from '../context/AuthContext';

interface RoleDraft {
  label: string;
  description?: string;
  permissions: Set<string>;
}

type UserRoleDrafts = Record<string, Set<string>>;

const AdminRolesPage = () => {
  const { hasPermission } = useAuth();
  const [permissions, setPermissions] = useState<PermissionDefinition[]>([]);
  const [roles, setRoles] = useState<RoleDefinition[]>([]);
  const [users, setUsers] = useState<UserAuthorizationSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [roleDraft, setRoleDraft] = useState<RoleDraft | null>(null);

  const [creatingRole, setCreatingRole] = useState(false);
  const [createForm, setCreateForm] = useState({
    name: '',
    label: '',
    description: '',
    permissions: new Set<string>()
  });

  const [userDrafts, setUserDrafts] = useState<UserRoleDrafts>({});
  const [savingRole, setSavingRole] = useState(false);
  const [cloningRole, setCloningRole] = useState(false);
  const [savingUserIds, setSavingUserIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!hasPermission('rbac.manage')) {
      setError('No cuentas con permisos para administrar roles.');
      setIsLoading(false);
      return;
    }

    const load = async () => {
      try {
        setIsLoading(true);
        const [permissionsResponse, rolesResponse, usersResponse] = await Promise.all([
          fetchPermissionsCatalog(),
          fetchRoleDefinitions(),
          fetchUsersWithRoles()
        ]);
        setPermissions(permissionsResponse);
        setRoles(rolesResponse);
        setUsers(usersResponse);
        setFeedback(null);
      } catch (err) {
        console.error('Error loading RBAC data', err);
        setError('No fue posible cargar la configuracion de roles.');
      } finally {
        setIsLoading(false);
      }
    };

    void load();
  }, [hasPermission]);

  useEffect(() => {
    const map: UserRoleDrafts = {};
    for (const user of users) {
      map[user.id] = new Set(user.assignedRoles.map((role) => role.id));
    }
    setUserDrafts(map);
  }, [users]);

  const selectedRole = useMemo(
    () => roles.find((role) => role.id === selectedRoleId) ?? null,
    [roles, selectedRoleId]
  );

  const handleSelectRole = (roleId: string) => {
    setSelectedRoleId(roleId);
    const role = roles.find((item) => item.id === roleId);
    if (role) {
      setRoleDraft({
        label: role.label,
        description: role.description,
        permissions: new Set(role.permissions.map((permission) => permission.name))
      });
    } else {
      setRoleDraft(null);
    }
  };

  const handleRolePermissionToggle = (permissionName: string, checked: boolean) => {
    setRoleDraft((current) => {
      if (!current) {
        return current;
      }
      const next = new Set(current.permissions);
      if (checked) {
        next.add(permissionName);
      } else {
        next.delete(permissionName);
      }
      return {
        ...current,
        permissions: next
      };
    });
  };

  const handleRoleFieldChange = (field: 'label' | 'description', value: string) => {
    setRoleDraft((current) => (current ? { ...current, [field]: value } : current));
  };

  const handleSaveRole = async () => {
    if (!selectedRoleId || !roleDraft || !selectedRole) {
      return;
    }
    if (!window.confirm(`Guardar los cambios del rol "${selectedRole.label}"?`)) {
      return;
    }
    try {
      setSavingRole(true);
      setError(null);
      const updated = await updateRoleDefinition(selectedRoleId, {
        label: roleDraft.label,
        description: roleDraft.description,
        permissions: Array.from(roleDraft.permissions)
      });
      setRoles((current) =>
        current.map((role) => (role.id === updated.id ? updated : role))
      );
      setFeedback('Rol actualizado correctamente.');
    } catch (err) {
      console.error('Failed to save role changes', err);
      setError('No fue posible guardar los cambios del rol seleccionado.');
    } finally {
      setSavingRole(false);
    }
  };

  const handleCloneRole = async () => {
    if (!selectedRole) {
      return;
    }
    const defaultName = `${selectedRole.name}-copy`;
    const nameInput = prompt('Identificador tecnico para el rol clonado', defaultName);
    if (nameInput === null) {
      return;
    }
    const trimmedName = nameInput.trim();
    if (!trimmedName) {
      setError('Debes indicar un identificador tecnico para el rol clonado.');
      return;
    }
    if (roles.some((role) => role.name === trimmedName)) {
      setError('Ya existe un rol con ese identificador tecnico.');
      return;
    }
    const defaultLabel = `${selectedRole.label} copia`;
    const labelInput = prompt('Etiqueta visible para el rol clonado', defaultLabel);
    if (labelInput === null) {
      return;
    }
    const descriptionInput = prompt(
      'Descripcion opcional para el rol clonado',
      selectedRole.description ?? ''
    );
    if (!window.confirm(`Crear un clon del rol "${selectedRole.label}" con estos datos?`)) {
      return;
    }

    try {
      setCloningRole(true);
      setError(null);
      setFeedback(null);
      const cloned = await cloneRoleDefinition(selectedRole.id, {
        name: trimmedName,
        label: (labelInput ?? defaultLabel).trim() || trimmedName,
        description: descriptionInput?.trim() || undefined
      });
      setRoles((current) => [...current, cloned]);
      setSelectedRoleId(cloned.id);
      setRoleDraft({
        label: cloned.label,
        description: cloned.description ?? undefined,
        permissions: new Set(cloned.permissions.map((permission) => permission.name))
      });
      setFeedback('Rol clonado correctamente.');
    } catch (err) {
      console.error('Failed to clone role', err);
      setError('No fue posible clonar el rol.');
    } finally {
      setCloningRole(false);
    }
  };
  const handleCreateRole = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!createForm.name.trim() || !createForm.label.trim()) {
      setError('El nombre y etiqueta del rol son obligatorios.');
      return;
    }
    if (!window.confirm('Crear el nuevo rol con la informacion ingresada?')) {
      return;
    }
    try {
      setCreatingRole(true);
      setError(null);
      const created = await createRoleDefinition({
        name: createForm.name.trim(),
        label: createForm.label.trim(),
        description: createForm.description.trim() || undefined,
        permissions: Array.from(createForm.permissions)
      });
      setRoles((current) => [...current, created]);
      setCreateForm({
        name: '',
        label: '',
        description: '',
        permissions: new Set<string>()
      });
      setFeedback('Rol creado correctamente.');
    } catch (err) {
      console.error('Failed to create role', err);
      setError('No fue posible crear el nuevo rol.');
    } finally {
      setCreatingRole(false);
    }
  };

  const handleCreateFormPermissionToggle = (permissionName: string, checked: boolean) => {
    setCreateForm((current) => {
      const nextPermissions = new Set(current.permissions);
      if (checked) {
        nextPermissions.add(permissionName);
      } else {
        nextPermissions.delete(permissionName);
      }
      return {
        ...current,
        permissions: nextPermissions
      };
    });
  };

  const handleUserRoleChange = (userId: string, roleId: string, checked: boolean) => {
    setUserDrafts((current) => {
      const existing = new Set(current[userId] ?? []);
      if (checked) {
        existing.add(roleId);
      } else {
        existing.delete(roleId);
      }
      return {
        ...current,
        [userId]: existing
      };
    });
  };

  const handleSaveUserRoles = async (userId: string) => {
    const draft = userDrafts[userId];
    if (!draft) {
      return;
    }
    if (!window.confirm('Actualizar los roles asignados para este usuario?')) {
      return;
    }
    try {
      setSavingUserIds((current) => new Set(current).add(userId));
      setError(null);
      const response = await assignRolesToUser(userId, Array.from(draft));
      setUsers((current) =>
        current.map((user) =>
          user.id === userId
            ? {
                ...user,
                assignedRoles: response.roles,
                permissions: response.permissions
              }
            : user
        )
      );
      setFeedback('Roles del usuario actualizados.');
    } catch (err) {
      console.error('Failed to update user roles', err);
      setError('No fue posible actualizar los roles del usuario.');
    } finally {
      setSavingUserIds((current) => {
        const next = new Set(current);
        next.delete(userId);
        return next;
      });
    }
  };

  if (!hasPermission('rbac.manage')) {
    return (
      <div className="card">
        <h2>Seguridad</h2>
        <p className="text-danger">
          No cuentas con permisos para administrar roles. Solicita acceso a un administrador.
        </p>
      </div>
    );
  }

  if (isLoading) {
    return <div className="card">Cargando configuracion de seguridad...</div>;
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <div className="card">
        <div className="card__header">
          <h2>Roles configurados</h2>
        </div>
        {error ? <p className="text-danger">{error}</p> : null}
        {feedback ? <p className="text-success">{feedback}</p> : null}
        <div className="roles-list">
          <ul className="list list--dense">
            {roles.map((role) => (
              <li key={role.id}>
                <button
                  type="button"
                  className={`link-button ${selectedRoleId === role.id ? 'is-active' : ''}`}
                  onClick={() => handleSelectRole(role.id)}
                >
                  {role.label} <span className="text-muted">({role.name})</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
        {selectedRole && roleDraft ? (
          <div className="role-details">
            <h3>Editar rol</h3>
            <label>
              Etiqueta
              <input
                value={roleDraft.label}
                onChange={(event) => handleRoleFieldChange('label', event.target.value)}
              />
            </label>
            <label>
              Descripcion
              <textarea
                value={roleDraft.description ?? ''}
                onChange={(event) => handleRoleFieldChange('description', event.target.value)}
                rows={2}
              />
            </label>
            <div className="role-permissions">
              <h4>Permisos asignados</h4>
              <div className="permissions-grid">
                {permissions.map((permission) => (
                  <label key={permission.id} className="checkbox">
                    <input
                      type="checkbox"
                      checked={roleDraft.permissions.has(permission.name)}
                      onChange={(event) =>
                        handleRolePermissionToggle(permission.name, event.target.checked)
                      }
                    />
                    <span>
                      <strong>{permission.label}</strong>
                      {permission.description ? (
                        <small className="text-muted">{permission.description}</small>
                      ) : null}
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <div className="button-row">
              <button
                type="button"
                className="button button--primary"
                onClick={handleSaveRole}
                disabled={savingRole}
              >
                {savingRole ? 'Guardando...' : 'Guardar cambios'}
              </button>
              <button
                type="button"
                className="button button--secondary"
                onClick={handleCloneRole}
                disabled={cloningRole}
              >
                {cloningRole ? 'Clonando...' : 'Clonar rol'}
              </button>
            </div>
          </div>
        ) : (
          <p className="text-muted">Selecciona un rol para editar permisos.</p>
        )}
      </div>

      <div className="card">
        <div className="card__header">
          <h2>Crear nuevo rol</h2>
        </div>
        <form className="form-grid" onSubmit={handleCreateRole}>
          <label>
            Nombre tecnico
            <input
              value={createForm.name}
              onChange={(event) =>
                setCreateForm((current) => ({ ...current, name: event.target.value }))
              }
              placeholder="ej. pos.supervisor"
              required
            />
          </label>
          <label>
            Etiqueta visible
            <input
              value={createForm.label}
              onChange={(event) =>
                setCreateForm((current) => ({ ...current, label: event.target.value }))
              }
              required
            />
          </label>
          <label>
            Descripcion
            <textarea
              value={createForm.description}
              onChange={(event) =>
                setCreateForm((current) => ({ ...current, description: event.target.value }))
              }
              rows={2}
            />
          </label>
          <div className="role-permissions">
            <h4>Permisos iniciales</h4>
            <div className="permissions-grid">
              {permissions.map((permission) => (
                <label key={permission.id} className="checkbox">
                  <input
                    type="checkbox"
                    checked={createForm.permissions.has(permission.name)}
                    onChange={(event) =>
                      handleCreateFormPermissionToggle(permission.name, event.target.checked)
                    }
                  />
                  <span>
                    <strong>{permission.label}</strong>
                    {permission.description ? (
                      <small className="text-muted">{permission.description}</small>
                    ) : null}
                  </span>
                </label>
              ))}
            </div>
          </div>
          <button className="button button--primary" type="submit" disabled={creatingRole}>
            {creatingRole ? 'Creando...' : 'Crear rol'}
          </button>
        </form>
      </div>

      <div className="card lg:col-span-2">
        <div className="card__header">
          <h2>Usuarios y roles asignados</h2>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Usuario</th>
                <th>Roles asignados</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const draftRoles = userDrafts[user.id] ?? new Set<string>();
                return (
                  <tr key={user.id}>
                    <td>
                      <strong>{user.name}</strong>
                      <div className="text-muted">{user.email}</div>
                    </td>
                    <td>
                      <div className="permissions-grid">
                        {roles.map((role) => (
                          <label key={role.id} className="checkbox checkbox--compact">
                            <input
                              type="checkbox"
                              checked={draftRoles.has(role.id)}
                              onChange={(event) =>
                                handleUserRoleChange(user.id, role.id, event.target.checked)
                              }
                            />
                            <span>{role.label}</span>
                          </label>
                        ))}
                      </div>
                    </td>
                    <td>
                      <button
                        type="button"
                        className="button button--secondary"
                        onClick={() => handleSaveUserRoles(user.id)}
                        disabled={savingUserIds.has(user.id)}
                      >
                        {savingUserIds.has(user.id) ? 'Guardando...' : 'Guardar'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AdminRolesPage;












