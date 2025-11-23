import { type FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  createCustomer,
  fetchCustomers,
  fetchInteractions,
  logInteraction
} from '../api/services';
import { formatCurrency, formatDate } from '../utils/format';

const CrmPage = () => {
  const queryClient = useQueryClient();
  const [selectedCustomer, setSelectedCustomer] = useState<string | 'all'>('all');
  const [customerForm, setCustomerForm] = useState({
    name: '',
    email: '',
    phone: '',
    taxId: '',
    address: ''
  });
  const [interactionForm, setInteractionForm] = useState({
    customerId: '',
    channel: 'MEETING' as const,
    subject: '',
    notes: '',
    scheduledAt: ''
  });

  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: fetchCustomers
  });

  const interactionsQuery = useQuery({
    queryKey: ['interactions', selectedCustomer],
    queryFn: () => fetchInteractions(selectedCustomer === 'all' ? undefined : selectedCustomer)
  });

  const createCustomerMutation = useMutation({
    mutationFn: createCustomer,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['customers'] });
      setCustomerForm({
        name: '',
        email: '',
        phone: '',
        taxId: '',
        address: ''
      });
    }
  });

  const logInteractionMutation = useMutation({
    mutationFn: logInteraction,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['interactions'] });
      setInteractionForm({
        customerId: '',
        channel: 'MEETING',
        subject: '',
        notes: '',
        scheduledAt: ''
      });
    }
  });

  const customersOptions = useMemo(() => customersQuery.data ?? [], [customersQuery.data]);

  const handleCustomerSubmit = (event: FormEvent) => {
    event.preventDefault();
    createCustomerMutation.mutate({
      name: customerForm.name,
      email: customerForm.email || undefined,
      phone: customerForm.phone || undefined,
      taxId: customerForm.taxId || undefined,
      address: customerForm.address || undefined
    });
  };

  const handleInteractionSubmit = (event: FormEvent) => {
    event.preventDefault();
    logInteractionMutation.mutate({
      customerId: interactionForm.customerId || undefined,
      channel: interactionForm.channel,
      subject: interactionForm.subject,
      notes: interactionForm.notes || undefined,
      scheduledAt: interactionForm.scheduledAt || undefined
    });
  };

  return (
    <div className="grid two-columns gap-xl">
      <div className="card">
        <div className="card__header">
          <h3>Clientes</h3>
          <select
            value={selectedCustomer}
            onChange={(event) => setSelectedCustomer(event.target.value as typeof selectedCustomer)}
          >
            <option value="all">Todos</option>
            {customersOptions.map((customer) => (
              <option key={customer.id} value={customer.id}>
                {customer.name}
              </option>
            ))}
          </select>
        </div>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Cliente</th>
                <th>Contacto</th>
                <th>Órdenes</th>
              </tr>
            </thead>
            <tbody>
              {customersQuery.isLoading ? (
                <tr>
                  <td colSpan={3}>Cargando clientes...</td>
                </tr>
              ) : customersQuery.isError ? (
                <tr>
                  <td colSpan={3} className="text-danger">
                    Error al cargar clientes.
                  </td>
                </tr>
              ) : customersQuery.data?.length ? (
                customersQuery.data
                  .filter((customer) => selectedCustomer === 'all' || customer.id === selectedCustomer)
                  .map((customer) => (
                    <tr key={customer.id}>
                      <td>
                        <strong>{customer.name}</strong>
                        <div className="text-muted">
                          Alta: {formatDate(customer.createdAt)}
                        </div>
                      </td>
                      <td>
                        <div className="stack gap-xxs">
                          <span>{customer.email ?? 'Sin correo'}</span>
                          <span>{customer.phone ?? 'Sin teléfono'}</span>
                          <span>{customer.address ?? 'Sin dirección'}</span>
                        </div>
                      </td>
                      <td>
                        <ul className="list list--dense">
                          {customer.salesOrders?.map((order) => (
                            <li key={order.id}>
                          {order.orderNumber} · {formatCurrency(Number(order.totalAmount ?? 0))}
                            </li>
                          ))}
                        </ul>
                      </td>
                    </tr>
                  ))
              ) : (
                <tr>
                  <td colSpan={3} className="text-muted">
                    Agrega tu primer cliente para comenzar.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <h4>Últimas interacciones</h4>
        <ul className="timeline">
          {interactionsQuery.isLoading ? (
            <li>Cargando interacciones...</li>
          ) : interactionsQuery.isError ? (
            <li className="text-danger">Error al cargar interacciones.</li>
          ) : interactionsQuery.data?.length ? (
            interactionsQuery.data.map((interaction) => (
              <li key={interaction.id}>
                <div className="timeline__header">
                  <strong>{interaction.subject}</strong>
                  <span className="badge">{interaction.channel}</span>
                </div>
                <div className="text-muted">{formatDate(interaction.createdAt)}</div>
                <p>{interaction.notes ?? 'Sin notas adicionales'}</p>
                {interaction.user ? (
                  <span className="text-muted">
                    Responsable: {interaction.user.name}
                  </span>
                ) : null}
              </li>
            ))
          ) : (
            <li className="text-muted">Aún no se han registrado interacciones.</li>
          )}
        </ul>
      </div>
      <div className="stack gap-lg">
        <div className="card">
          <h3>Nuevo cliente</h3>
          <form className="stack gap-md" onSubmit={handleCustomerSubmit}>
            <label className="field">
              <span>Nombre</span>
              <input
                required
                value={customerForm.name}
                onChange={(event) =>
                  setCustomerForm((prev) => ({ ...prev, name: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>Correo</span>
              <input
                type="email"
                value={customerForm.email}
                onChange={(event) =>
                  setCustomerForm((prev) => ({ ...prev, email: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>Teléfono</span>
              <input
                value={customerForm.phone}
                onChange={(event) =>
                  setCustomerForm((prev) => ({ ...prev, phone: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>NIT / Identificación</span>
              <input
                value={customerForm.taxId}
                onChange={(event) =>
                  setCustomerForm((prev) => ({ ...prev, taxId: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>Dirección</span>
              <input
                value={customerForm.address}
                onChange={(event) =>
                  setCustomerForm((prev) => ({ ...prev, address: event.target.value }))
                }
              />
            </label>
            <button
              className="button button--primary"
              type="submit"
              disabled={createCustomerMutation.isPending}
            >
              {createCustomerMutation.isPending ? 'Guardando...' : 'Registrar cliente'}
            </button>
            {createCustomerMutation.isError ? (
              <p className="text-danger">No se pudo crear el cliente.</p>
            ) : null}
            {createCustomerMutation.isSuccess ? (
              <p className="text-success">Cliente creado correctamente.</p>
            ) : null}
          </form>
        </div>
        <div className="card">
          <h3>Registrar interacción</h3>
          <form className="stack gap-md" onSubmit={handleInteractionSubmit}>
            <label className="field">
              <span>Cliente (opcional)</span>
              <select
                value={interactionForm.customerId}
                onChange={(event) =>
                  setInteractionForm((prev) => ({ ...prev, customerId: event.target.value }))
                }
              >
                <option value="">Sin cliente asociado</option>
                {customersOptions.map((customer) => (
                  <option key={customer.id} value={customer.id}>
                    {customer.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Canal</span>
              <select
                value={interactionForm.channel}
                onChange={(event) =>
                  setInteractionForm((prev) => ({
                    ...prev,
                    channel: event.target.value as typeof prev.channel
                  }))
                }
              >
                <option value="EMAIL">Email</option>
                <option value="PHONE">Teléfono</option>
                <option value="MEETING">Reunión</option>
                <option value="NOTE">Nota interna</option>
              </select>
            </label>
            <label className="field">
              <span>Asunto</span>
              <input
                required
                value={interactionForm.subject}
                onChange={(event) =>
                  setInteractionForm((prev) => ({ ...prev, subject: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>Notas</span>
              <textarea
                rows={3}
                value={interactionForm.notes}
                onChange={(event) =>
                  setInteractionForm((prev) => ({ ...prev, notes: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>Programado</span>
              <input
                type="datetime-local"
                value={interactionForm.scheduledAt}
                onChange={(event) =>
                  setInteractionForm((prev) => ({ ...prev, scheduledAt: event.target.value }))
                }
              />
            </label>
            <button
              className="button button--secondary"
              type="submit"
              disabled={logInteractionMutation.isPending}
            >
              {logInteractionMutation.isPending ? 'Guardando...' : 'Registrar interacción'}
            </button>
            {logInteractionMutation.isError ? (
              <p className="text-danger">No se pudo registrar la interacción.</p>
            ) : null}
            {logInteractionMutation.isSuccess ? (
              <p className="text-success">Interacción registrada.</p>
            ) : null}
          </form>
        </div>
      </div>
    </div>
  );
};

export default CrmPage;
