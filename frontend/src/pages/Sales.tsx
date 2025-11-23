import { type FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  createInvoice,
  createSalesOrder,
  fetchCustomers,
  fetchProducts,
  fetchSalesOrders,
  updateSalesOrderStatus,
  type Product,
  type SalesOrder
} from '../api/services';
import { formatCurrency, formatDate } from '../utils/format';

const statusOptions: SalesOrder['status'][] = ['DRAFT', 'CONFIRMED', 'FULFILLED', 'CANCELLED'];

interface SalesOrderItemForm {
  productId: string;
  quantity: number;
  unitPrice: string;
  discountPct: string;
}

const createEmptyItem = (): SalesOrderItemForm => ({
  productId: '',
  quantity: 1,
  unitPrice: '',
  discountPct: '0'
});

const SalesPage = () => {
  const queryClient = useQueryClient();
  const [selectedOrder, setSelectedOrder] = useState<string | null>(null);
  const [form, setForm] = useState({
    customerId: '',
    issuedAt: '',
    dueAt: '',
    items: [createEmptyItem()]
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const ordersQuery = useQuery({
    queryKey: ['sales-orders'],
    queryFn: fetchSalesOrders,
    refetchInterval: 60_000
  });

  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: fetchCustomers
  });

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: fetchProducts
  });

  const statusMutation = useMutation({
    mutationFn: ({ orderId, status }: { orderId: string; status: SalesOrder['status'] }) =>
      updateSalesOrderStatus(orderId, status),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
    }
  });

  const invoiceMutation = useMutation({
    mutationFn: (orderId: string) =>
      createInvoice(orderId, { issueDate: new Date().toISOString() }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
    }
  });

  const createOrderMutation = useMutation({
    mutationFn: createSalesOrder,
    onSuccess: () => {
      setForm({
        customerId: '',
        issuedAt: '',
        dueAt: '',
        items: [createEmptyItem()]
      });
      setFormError(null);
      setFormSuccess('Orden creada correctamente.');
      void queryClient.invalidateQueries({ queryKey: ['sales-orders'] });
    },
    onError: () => {
      setFormSuccess(null);
      setFormError('No se pudo crear la orden. Verifica los datos e intenta de nuevo.');
    }
  });

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    productsQuery.data?.forEach((product) => map.set(product.id, product));
    return map;
  }, [productsQuery.data]);

  const formTotal = useMemo(() => {
    return form.items.reduce((acc, item) => {
      if (!item.productId) {
        return acc;
      }
      const product = productMap.get(item.productId);
      const price =
        item.unitPrice !== ''
          ? Number(item.unitPrice)
          : Number(product?.unitPrice ?? 0);
      const discount = Number(item.discountPct || 0);
      const quantity = Number(item.quantity || 0);
      const discountFactor = 1 - discount / 100;
      return acc + price * quantity * discountFactor;
    }, 0);
  }, [form.items, productMap]);

  const handleItemChange = (
    index: number,
    field: keyof SalesOrderItemForm,
    value: string | number
  ) => {
    setForm((prev) => {
      const nextItems = [...prev.items];
      const current = nextItems[index];
      if (!current) {
        return prev;
      }

      if (field === 'productId') {
        const product = productMap.get(String(value));
        nextItems[index] = {
          ...current,
          productId: String(value),
          unitPrice:
            current.unitPrice || product?.unitPrice
              ? String(product?.unitPrice ?? current.unitPrice)
              : current.unitPrice
        };
      } else if (field === 'quantity') {
        nextItems[index] = { ...current, quantity: Number(value) };
      } else {
        nextItems[index] = { ...current, [field]: String(value) };
      }

      return { ...prev, items: nextItems };
    });
  };

  const addItemRow = () => {
    setForm((prev) => ({ ...prev, items: [...prev.items, createEmptyItem()] }));
  };

  const removeItemRow = (index: number) => {
    setForm((prev) => {
      if (prev.items.length === 1) {
        return prev;
      }
      const nextItems = prev.items.filter((_, idx) => idx !== index);
      return { ...prev, items: nextItems };
    });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!form.customerId) {
      setFormError('Selecciona un cliente.');
      return;
    }

    const sanitizedItems = form.items
      .map((item) => {
        const quantity = Number(item.quantity);
        const productId = item.productId;
        const product = productMap.get(productId);
        const unitPrice =
          item.unitPrice !== ''
            ? Number(item.unitPrice)
            : Number(product?.unitPrice ?? 0);
        const discount = Number(item.discountPct || 0);

        if (!productId || !Number.isFinite(quantity) || quantity <= 0) {
          return null;
        }

        return {
          productId,
          quantity,
          unitPrice: Number.isFinite(unitPrice) ? unitPrice : undefined,
          discountPct: Number.isFinite(discount) ? discount : undefined
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (sanitizedItems.length === 0) {
      setFormError('Agrega al menos un producto válido.');
      return;
    }

    createOrderMutation.mutate({
      customerId: form.customerId,
      issuedAt: form.issuedAt ? new Date(form.issuedAt).toISOString() : undefined,
      dueAt: form.dueAt ? new Date(form.dueAt).toISOString() : undefined,
      items: sanitizedItems
    });
  };

  return (
    <div className="stack gap-xl">
      <div className="card">
        <h3>Crear orden de venta</h3>
        <form className="stack gap-md" onSubmit={handleSubmit}>
          <label className="field">
            <span>Cliente</span>
            <select
              required
              value={form.customerId}
              onChange={(event) => setForm((prev) => ({ ...prev, customerId: event.target.value }))}
            >
              <option value="">Selecciona un cliente</option>
              {customersQuery.data?.map((customer) => (
                <option key={customer.id} value={customer.id}>
                  {customer.name}
                </option>
              ))}
            </select>
            {customersQuery.isLoading ? (
              <span className="text-muted">Cargando clientes...</span>
            ) : customersQuery.isError ? (
              <span className="text-danger">No se pudieron cargar los clientes.</span>
            ) : null}
          </label>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '1rem' }}>
            <label className="field">
              <span>Fecha emisión</span>
              <input
                type="date"
                value={form.issuedAt}
                onChange={(event) => setForm((prev) => ({ ...prev, issuedAt: event.target.value }))}
              />
            </label>
            <label className="field">
              <span>Fecha vencimiento</span>
              <input
                type="date"
                value={form.dueAt}
                onChange={(event) => setForm((prev) => ({ ...prev, dueAt: event.target.value }))}
              />
            </label>
          </div>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Cantidad</th>
                  <th>Precio unitario</th>
                  <th>Descuento %</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {form.items.map((item, index) => (
                  <tr key={index}>
                    <td>
                      <select
                        value={item.productId}
                        onChange={(event) => handleItemChange(index, 'productId', event.target.value)}
                      >
                        <option value="">Selecciona...</option>
                        {productsQuery.data?.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name} ({product.sku})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="number"
                        min={1}
                        value={item.quantity}
                        onChange={(event) => handleItemChange(index, 'quantity', Number(event.target.value))}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        value={item.unitPrice}
                        onChange={(event) => handleItemChange(index, 'unitPrice', event.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        value={item.discountPct}
                        onChange={(event) => handleItemChange(index, 'discountPct', event.target.value)}
                      />
                    </td>
                    <td>
                      <button
                        className="button button--secondary"
                        type="button"
                        onClick={() => removeItemRow(index)}
                        disabled={form.items.length === 1}
                      >
                        Quitar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <button className="button button--secondary" type="button" onClick={addItemRow}>
            Añadir producto
          </button>
          <div className="metric">
            <span className="metric__label">Total estimado</span>
            <span className="metric__value">{formatCurrency(formTotal)}</span>
          </div>
          <button className="button button--primary" type="submit" disabled={createOrderMutation.isPending}>
            {createOrderMutation.isPending ? 'Creando...' : 'Crear orden'}
          </button>
          {formError ? <p className="text-danger">{formError}</p> : null}
          {formSuccess ? <p className="text-success">{formSuccess}</p> : null}
        </form>
      </div>

      <div className="card">
        <div className="card__header">
          <h3>Órdenes de venta</h3>
          <span className="pill">{ordersQuery.data?.length ?? 0} registros</span>
        </div>
        {ordersQuery.isLoading ? (
          <p>Cargando órdenes...</p>
        ) : ordersQuery.isError ? (
          <p className="text-danger">No fue posible cargar las órdenes.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Número</th>
                  <th>Cliente</th>
                  <th>Estado</th>
                  <th>Total</th>
                  <th>Facturas</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {ordersQuery.data?.length ? (
                  ordersQuery.data.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <strong>{order.orderNumber}</strong>
                        <div className="text-muted">
                          {formatDate(order.issuedAt ?? undefined)}
                        </div>
                      </td>
                      <td>{order.customer?.name}</td>
                      <td>
                        <select
                          value={order.status}
                          onChange={(event) =>
                            statusMutation.mutate({
                              orderId: order.id,
                              status: event.target.value as SalesOrder['status']
                            })
                          }
                        >
                          {statusOptions.map((status) => (
                            <option key={status} value={status}>
                              {status}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td>{formatCurrency(order.totalAmount)}</td>
                      <td>
                        {order.invoices.length ? (
                          <ul className="list list--dense">
                            {order.invoices.map((invoice) => (
                              <li key={invoice.id}>
                                {invoice.invoiceNumber} · {invoice.status} ·{' '}
                                {formatCurrency(invoice.amount)}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <span className="text-muted">Sin facturas</span>
                        )}
                      </td>
                      <td>
                        <button
                          className="button button--secondary"
                          type="button"
                          onClick={() => {
                            setSelectedOrder(order.id);
                            invoiceMutation.mutate(order.id);
                          }}
                          disabled={
                            (invoiceMutation.isPending && selectedOrder === order.id) ||
                            order.invoices.length > 0
                          }
                        >
                          {invoiceMutation.isPending && selectedOrder === order.id
                            ? 'Generando...'
                            : order.invoices.length > 0
                              ? 'Factura emitida'
                              : 'Generar factura'}
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="text-muted">
                      Aún no hay órdenes registradas.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default SalesPage;

