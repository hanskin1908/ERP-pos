import { type FormEvent, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  createPurchaseOrder,
  createSupplier,
  fetchProducts,
  fetchPurchaseOrders,
  fetchSuppliers,
  fetchWarehouses,
  receivePurchaseOrder,
  type Product,
  type PurchaseOrder
} from '../api/services';
import { formatCurrency, formatDate } from '../utils/format';

const statusLabels: Record<PurchaseOrder['status'], string> = {
  DRAFT: 'Borrador',
  SENT: 'Enviado',
  RECEIVED: 'Recibido',
  CANCELLED: 'Cancelado'
};

interface PurchaseOrderItemForm {
  productId: string;
  quantity: number;
  unitPrice: string;
}

const createPurchaseItem = (): PurchaseOrderItemForm => ({
  productId: '',
  quantity: 1,
  unitPrice: ''
});

const ProcurementPage = () => {
  const queryClient = useQueryClient();
  const [warehouseSelection, setWarehouseSelection] = useState<Record<string, string>>({});
  const [form, setForm] = useState({
    supplierId: '',
    expectedAt: '',
    items: [createPurchaseItem()]
  });
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [supplierForm, setSupplierForm] = useState({
    name: '',
    email: '',
    phone: '',
    taxId: '',
    address: ''
  });
  const [supplierError, setSupplierError] = useState<string | null>(null);
  const [supplierSuccess, setSupplierSuccess] = useState<string | null>(null);

  const ordersQuery = useQuery({
    queryKey: ['purchase-orders'],
    queryFn: fetchPurchaseOrders
  });

  const warehousesQuery = useQuery({
    queryKey: ['warehouses'],
    queryFn: fetchWarehouses
  });

  const suppliersQuery = useQuery({
    queryKey: ['suppliers'],
    queryFn: fetchSuppliers
  });

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: fetchProducts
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
      const unitPrice =
        item.unitPrice !== ''
          ? Number(item.unitPrice)
          : Number(product?.unitPrice ?? 0);
      return acc + unitPrice * Number(item.quantity || 0);
    }, 0);
  }, [form.items, productMap]);

  const receiveMutation = useMutation({
    mutationFn: ({ orderId, warehouseId }: { orderId: string; warehouseId: string }) =>
      receivePurchaseOrder(orderId, { warehouseId }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-stock'] });
    }
  });

  const createSupplierMutation = useMutation({
    mutationFn: createSupplier,
    onSuccess: () => {
      setSupplierForm({
        name: '',
        email: '',
        phone: '',
        taxId: '',
        address: ''
      });
      setSupplierError(null);
      setSupplierSuccess('Proveedor creado correctamente.');
      void queryClient.invalidateQueries({ queryKey: ['suppliers'] });
    },
    onError: (error: unknown) => {
      setSupplierSuccess(null);
      if (isAxiosError(error)) {
        const payload = error.response?.data as { message?: string } | undefined;
        setSupplierError(payload?.message ?? error.message ?? 'No se pudo crear el proveedor.');
      } else if (error instanceof Error) {
        setSupplierError(error.message);
      } else {
        setSupplierError('No se pudo crear el proveedor.');
      }
    }
  });

  const createPurchaseOrderMutation = useMutation({
    mutationFn: createPurchaseOrder,
    onSuccess: () => {
      setForm({
        supplierId: '',
        expectedAt: '',
        items: [createPurchaseItem()]
      });
      setFormError(null);
      setFormSuccess('Orden de compra creada correctamente.');
      void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
    },
    onError: () => {
      setFormSuccess(null);
      setFormError('No se pudo crear la orden de compra.');
    }
  });

  const handleSupplierSubmit = (event: FormEvent) => {
    event.preventDefault();
    setSupplierError(null);
    setSupplierSuccess(null);

    if (!supplierForm.name.trim()) {
      setSupplierError('El nombre es obligatorio.');
      return;
    }

    const email = supplierForm.email.trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setSupplierError('Ingresa un correo válido (ejemplo: proveedor@empresa.com).');
      return;
    }

    createSupplierMutation.mutate({
      name: supplierForm.name.trim(),
      email: email || undefined,
      phone: supplierForm.phone.trim() || undefined,
      taxId: supplierForm.taxId.trim() || undefined,
      address: supplierForm.address.trim() || undefined
    });
  };

  const handleItemChange = (
    index: number,
    field: keyof PurchaseOrderItemForm,
    value: string | number
  ) => {
    setForm((prev) => {
      const nextItems = [...prev.items];
      const current = nextItems[index];
      if (!current) return prev;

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

  const addItem = () => {
    setForm((prev) => ({ ...prev, items: [...prev.items, createPurchaseItem()] }));
  };

  const removeItem = (index: number) => {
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

    if (!form.supplierId) {
      setFormError('Selecciona un proveedor.');
      return;
    }

    const sanitizedItems = form.items
      .map((item) => {
        if (!item.productId) return null;
        const quantity = Number(item.quantity);
        const product = productMap.get(item.productId);
        const unitPrice =
          item.unitPrice !== ''
            ? Number(item.unitPrice)
            : Number(product?.unitPrice ?? 0);

        if (!Number.isFinite(quantity) || quantity <= 0) {
          return null;
        }

        return {
          productId: item.productId,
          quantity,
          unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null);

    if (sanitizedItems.length === 0) {
      setFormError('Agrega productos válidos a la orden.');
      return;
    }

    createPurchaseOrderMutation.mutate({
      supplierId: form.supplierId,
      expectedAt: form.expectedAt ? new Date(form.expectedAt).toISOString() : undefined,
      items: sanitizedItems
    });
  };

  return (
    <div className="grid two-columns gap-xl">
      <div className="stack gap-lg">
        <div className="card">
          <h3>Registrar proveedor</h3>
          <form className="stack gap-md" onSubmit={handleSupplierSubmit}>
            <label className="field">
              <span>Nombre</span>
              <input
                required
                value={supplierForm.name}
                onChange={(event) =>
                  setSupplierForm((prev) => ({ ...prev, name: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>Correo</span>
              <input
                type="email"
                value={supplierForm.email}
                onChange={(event) =>
                  setSupplierForm((prev) => ({ ...prev, email: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>Teléfono</span>
              <input
                value={supplierForm.phone}
                onChange={(event) =>
                  setSupplierForm((prev) => ({ ...prev, phone: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>NIT / Identificación</span>
              <input
                value={supplierForm.taxId}
                onChange={(event) =>
                  setSupplierForm((prev) => ({ ...prev, taxId: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>Dirección</span>
              <input
                value={supplierForm.address}
                onChange={(event) =>
                  setSupplierForm((prev) => ({ ...prev, address: event.target.value }))
                }
              />
            </label>
            <button className="button button--secondary" type="submit" disabled={createSupplierMutation.isPending}>
              {createSupplierMutation.isPending ? 'Guardando...' : 'Crear proveedor'}
            </button>
            {supplierError ? <p className="text-danger">{supplierError}</p> : null}
            {supplierSuccess ? <p className="text-success">{supplierSuccess}</p> : null}
          </form>
        </div>

        <div className="card">
          <h3>Crear orden de compra</h3>
          <form className="stack gap-md" onSubmit={handleSubmit}>
            <label className="field">
              <span>Proveedor</span>
              <select
                required
                value={form.supplierId}
                onChange={(event) => setForm((prev) => ({ ...prev, supplierId: event.target.value }))}
              >
                <option value="">Selecciona un proveedor</option>
                {suppliersQuery.data?.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
              </select>
              {suppliersQuery.isLoading ? (
                <span className="text-muted">Cargando proveedores...</span>
              ) : suppliersQuery.isError ? (
                <span className="text-danger">No se pudieron cargar los proveedores.</span>
              ) : null}
            </label>
            <label className="field">
              <span>Fecha esperada</span>
              <input
                type="date"
                value={form.expectedAt}
                onChange={(event) => setForm((prev) => ({ ...prev, expectedAt: event.target.value }))}
              />
            </label>
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Cantidad</th>
                    <th>Precio unitario</th>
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
                        <button
                          className="button button--secondary"
                          type="button"
                          onClick={() => removeItem(index)}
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
            <button className="button button--secondary" type="button" onClick={addItem}>
              Añadir producto
            </button>
            <div className="metric">
              <span className="metric__label">Total estimado</span>
              <span className="metric__value">{formatCurrency(formTotal)}</span>
            </div>
            <button
              className="button button--primary"
              type="submit"
              disabled={createPurchaseOrderMutation.isPending}
            >
              {createPurchaseOrderMutation.isPending ? 'Creando...' : 'Crear orden'}
            </button>
            {formError ? <p className="text-danger">{formError}</p> : null}
            {formSuccess ? <p className="text-success">{formSuccess}</p> : null}
          </form>
        </div>
      </div>
      <div className="card">
        <div className="card__header">
          <h3>Órdenes de compra</h3>
          <span className="pill">{ordersQuery.data?.length ?? 0}</span>
        </div>
        {ordersQuery.isLoading ? (
          <p>Cargando compras...</p>
        ) : ordersQuery.isError ? (
          <p className="text-danger">No fue posible cargar las órdenes de compra.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Orden</th>
                  <th>Proveedor</th>
                  <th>Estado</th>
                  <th>Total</th>
                  <th>Detalle</th>
                  <th>Recepción</th>
                </tr>
              </thead>
              <tbody>
                {ordersQuery.data?.length ? (
                  ordersQuery.data.map((order) => (
                    <tr key={order.id}>
                      <td>
                        <strong>{order.orderNumber}</strong>
                        <div className="text-muted">{formatDate(order.expectedAt ?? undefined)}</div>
                      </td>
                      <td>{order.supplier?.name}</td>
                      <td>{statusLabels[order.status]}</td>
                      <td>{formatCurrency(order.totalAmount)}</td>
                      <td>
                        <ul className="list list--dense">
                          {order.items.map((item) => (
                            <li key={item.id}>
                              {item.product.name} · {item.quantity} uds · {formatCurrency(item.unitPrice)}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td>
                        {order.status === 'RECEIVED' ? (
                          <span className="text-success">Recibido</span>
                        ) : (
                          <div className="stack gap-sm">
                            <select
                              value={warehouseSelection[order.id] ?? ''}
                              onChange={(event) =>
                                setWarehouseSelection((prev) => ({
                                  ...prev,
                                  [order.id]: event.target.value
                                }))
                              }
                            >
                              <option value="">Selecciona almacén</option>
                              {warehousesQuery.data?.map((warehouse) => (
                                <option key={warehouse.id} value={warehouse.id}>
                                  {warehouse.name}
                                </option>
                              ))}
                            </select>
                            <button
                              className="button button--primary"
                              type="button"
                              disabled={receiveMutation.isPending || !warehouseSelection[order.id]}
                              onClick={() =>
                                receiveMutation.mutate({
                                  orderId: order.id,
                                  warehouseId: warehouseSelection[order.id]
                                })
                              }
                            >
                              {receiveMutation.isPending ? 'Registrando...' : 'Registrar recepción'}
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="text-muted">
                      Aún no hay órdenes creadas.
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

export default ProcurementPage;
