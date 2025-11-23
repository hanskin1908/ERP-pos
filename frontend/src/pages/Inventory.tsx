import { type FormEvent, useMemo, useState } from 'react';
import { isAxiosError } from 'axios';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import {
  createInventoryMovement,
  createProduct,
  createWarehouse,
  fetchInventoryStock,
  fetchProducts,
  fetchSuppliers,
  fetchWarehouses
} from '../api/services';
import { formatCurrency } from '../utils/format';

const productSchema = z.object({
  sku: z.string().min(1, 'SKU requerido'),
  name: z.string().min(1, 'Nombre requerido'),
  description: z.string().optional(),
  unitPrice: z.number().nonnegative('El precio debe ser mayor o igual a cero')
});

type MovementFormState = {
  productId: string;
  warehouseId: string;
  quantity: number;
  type: 'INBOUND' | 'OUTBOUND' | 'ADJUSTMENT';
  reason: string;
};

const initialMovementState: MovementFormState = {
  productId: '',
  warehouseId: '',
  quantity: 0,
  type: 'INBOUND',
  reason: ''
};

const initialProductState = {
  sku: '',
  name: '',
  description: '',
  unitPrice: '',
  supplierId: ''
};

const initialWarehouseState = {
  name: '',
  location: ''
};

const InventoryPage = () => {
  const queryClient = useQueryClient();
  const [movement, setMovement] = useState<MovementFormState>(initialMovementState);
  const [productForm, setProductForm] = useState(initialProductState);
  const [productError, setProductError] = useState<string | null>(null);
  const [productFeedback, setProductFeedback] = useState<string | null>(null);
  const [warehouseForm, setWarehouseForm] = useState(initialWarehouseState);
  const [warehouseError, setWarehouseError] = useState<string | null>(null);
  const [warehouseFeedback, setWarehouseFeedback] = useState<string | null>(null);

  const productsQuery = useQuery({
    queryKey: ['products'],
    queryFn: fetchProducts
  });

  const warehousesQuery = useQuery({
    queryKey: ['warehouses'],
    queryFn: fetchWarehouses
  });

  const suppliersQuery = useQuery({
    queryKey: ['suppliers'],
    queryFn: fetchSuppliers
  });

  const stockQuery = useQuery({
    queryKey: ['inventory-stock'],
    queryFn: fetchInventoryStock,
    refetchInterval: 60_000
  });

  const movementMutation = useMutation({
    mutationFn: createInventoryMovement,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['inventory-stock'] });
      setMovement(initialMovementState);
    }
  });

  const createProductMutation = useMutation({
    mutationFn: createProduct,
    onSuccess: () => {
      setProductForm(initialProductState);
      setProductError(null);
      setProductFeedback('Producto creado correctamente.');
      void queryClient.invalidateQueries({ queryKey: ['products'] });
      void queryClient.invalidateQueries({ queryKey: ['inventory-stock'] });
    },
    onError: (error: unknown) => {
      let message = 'No se pudo crear el producto.';
      if (isAxiosError(error)) {
        const payload = error.response?.data as { message?: string } | undefined;
        message = payload?.message ?? error.message ?? message;
      } else if (error instanceof Error) {
        message = error.message;
      }
      setProductFeedback(null);
      setProductError(message);
    }
  });

  const createWarehouseMutation = useMutation({
    mutationFn: createWarehouse,
    onSuccess: () => {
      setWarehouseForm(initialWarehouseState);
      setWarehouseError(null);
      setWarehouseFeedback('Almacen creado correctamente.');
      void queryClient.invalidateQueries({ queryKey: ['warehouses'] });
    },
    onError: (error: unknown) => {
      let message = 'No se pudo crear el almacen.';
      if (isAxiosError(error)) {
        const payload = error.response?.data as { message?: string } | undefined;
        message = payload?.message ?? error.message ?? message;
      } else if (error instanceof Error) {
        message = error.message;
      }
      setWarehouseFeedback(null);
      setWarehouseError(message);
    }
  });

  const totalValue = useMemo(() => {
    if (!stockQuery.data) return 0;
    return stockQuery.data.reduce((acc, item) => {
      const product = productsQuery.data?.find((prod) => prod.id === item.product.id);
      const unitPrice = Number(product?.unitPrice ?? 0);
      return acc + unitPrice * item.quantity;
    }, 0);
  }, [stockQuery.data, productsQuery.data]);

  const handleMovementSubmit = (event: FormEvent) => {
    event.preventDefault();
    movementMutation.mutate({
      productId: movement.productId,
      warehouseId: movement.warehouseId,
      quantity: Number(movement.quantity),
      type: movement.type,
      reason: movement.reason || undefined
    });
  };

  const handleProductSubmit = (event: FormEvent) => {
    event.preventDefault();
    setProductError(null);
    setProductFeedback(null);

    const unitPriceNumber = Number(productForm.unitPrice);
    if (!Number.isFinite(unitPriceNumber)) {
      setProductError('Precio invalido.');
      return;
    }

    const parsed = productSchema.safeParse({
      sku: productForm.sku.trim(),
      name: productForm.name.trim(),
      description: productForm.description.trim() || undefined,
      unitPrice: unitPriceNumber
    });

    if (!parsed.success) {
      const firstError = parsed.error.issues[0]?.message ?? 'Formulario invalido.';
      setProductError(firstError);
      return;
    }

    createProductMutation.mutate({
      ...parsed.data,
      supplierId: productForm.supplierId || undefined
    });
  };

  const handleWarehouseSubmit = (event: FormEvent) => {
    event.preventDefault();
    setWarehouseError(null);
    setWarehouseFeedback(null);

    if (!warehouseForm.name.trim()) {
      setWarehouseError('El nombre es obligatorio.');
      return;
    }

    createWarehouseMutation.mutate({
      name: warehouseForm.name.trim(),
      location: warehouseForm.location.trim() || undefined
    });
  };

  return (
    <div className="grid two-columns gap-xl">
      <div className="stack gap-lg">
        <div className="card">
          <div className="card__header">
            <h3>Stock por almacen</h3>
            <span className="pill">{formatCurrency(totalValue)}</span>
          </div>
          {stockQuery.isLoading ? (
            <p>Cargando inventario...</p>
          ) : stockQuery.isError ? (
            <p className="text-danger">No fue posible cargar el inventario.</p>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>Almacen</th>
                    <th>Cantidad</th>
                  </tr>
                </thead>
                <tbody>
                  {stockQuery.data?.length ? (
                    stockQuery.data.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.product.name}</strong>
                          <div className="text-muted">{item.product.sku}</div>
                        </td>
                        <td>{item.warehouse.name}</td>
                        <td>{item.quantity}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={3} className="text-muted">
                        Aun no hay existencias registradas.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
        <div className="card">
          <div className="card__header">
            <h3>Catalogo de productos</h3>
            <span className="pill">{productsQuery.data?.length ?? 0}</span>
          </div>
          {productsQuery.isLoading ? (
            <p>Cargando productos...</p>
          ) : productsQuery.isError ? (
            <p className="text-danger">No fue posible cargar el catalogo.</p>
          ) : (
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>SKU</th>
                    <th>Precio</th>
                  </tr>
                </thead>
                <tbody>
                  {productsQuery.data?.length ? (
                    productsQuery.data.map((product) => (
                      <tr key={product.id}>
                        <td>
                          <strong>{product.name}</strong>
                          {product.description ? (
                            <div className="text-muted">{product.description}</div>
                          ) : null}
                        </td>
                        <td>{product.sku}</td>
                        <td>{formatCurrency(Number(product.unitPrice ?? 0))}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={3} className="text-muted">
                        Aun no hay productos registrados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
      <div className="stack gap-lg">
        <div className="card">
          <h3>Registrar movimiento</h3>
          <form className="stack gap-md" onSubmit={handleMovementSubmit}>
            <label className="field">
              <span>Producto</span>
              <select
                required
                value={movement.productId}
                onChange={(event) =>
                  setMovement((prev) => ({ ...prev, productId: event.target.value }))
                }
              >
                <option value="">Selecciona un producto</option>
                {productsQuery.data?.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.name} ({product.sku})
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Almacen</span>
              <select
                required
                value={movement.warehouseId}
                onChange={(event) =>
                  setMovement((prev) => ({ ...prev, warehouseId: event.target.value }))
                }
              >
                <option value="">Selecciona un almacen</option>
                {warehousesQuery.data?.map((warehouse) => (
                  <option key={warehouse.id} value={warehouse.id}>
                    {warehouse.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>Tipo</span>
              <select
                value={movement.type}
                onChange={(event) =>
                  setMovement((prev) => ({ ...prev, type: event.target.value as typeof prev.type }))
                }
              >
                <option value="INBOUND">Entrada</option>
                <option value="OUTBOUND">Salida</option>
                <option value="ADJUSTMENT">Ajuste</option>
              </select>
            </label>
            <label className="field">
              <span>Cantidad</span>
              <input
                type="number"
                min={movement.type === 'OUTBOUND' ? 1 : 0}
                required
                value={movement.quantity}
                onChange={(event) =>
                  setMovement((prev) => ({ ...prev, quantity: Number(event.target.value) }))
                }
              />
            </label>
            <label className="field">
              <span>Motivo</span>
              <textarea
                value={movement.reason}
                onChange={(event) =>
                  setMovement((prev) => ({ ...prev, reason: event.target.value }))
                }
                rows={3}
              />
            </label>
            <button
              className="button button--primary"
              type="submit"
              disabled={movementMutation.isPending}
            >
              {movementMutation.isPending ? 'Registrando...' : 'Registrar movimiento'}
            </button>
            {movementMutation.isError ? (
              <p className="text-danger">No se pudo registrar el movimiento.</p>
            ) : null}
            {movementMutation.isSuccess ? (
              <p className="text-success">Movimiento registrado correctamente.</p>
            ) : null}
          </form>
        </div>
        <div className="card">
          <h3>Registrar producto</h3>
          <form className="stack gap-md" onSubmit={handleProductSubmit}>
            <label className="field">
              <span>SKU</span>
              <input
                required
                value={productForm.sku}
                onChange={(event) =>
                  setProductForm((prev) => ({ ...prev, sku: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>Nombre</span>
              <input
                required
                value={productForm.name}
                onChange={(event) =>
                  setProductForm((prev) => ({ ...prev, name: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>Descripcion</span>
              <textarea
                rows={3}
                value={productForm.description}
                onChange={(event) =>
                  setProductForm((prev) => ({ ...prev, description: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>Proveedor</span>
              <select
                value={productForm.supplierId}
                onChange={(event) =>
                  setProductForm((prev) => ({ ...prev, supplierId: event.target.value }))
                }
              >
                <option value="">Sin proveedor</option>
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
              <span>Precio unitario</span>
              <input
                required
                type="number"
                min={0}
                step="0.01"
                value={productForm.unitPrice}
                onChange={(event) =>
                  setProductForm((prev) => ({ ...prev, unitPrice: event.target.value }))
                }
              />
            </label>
            <button
              className="button button--secondary"
              type="submit"
              disabled={createProductMutation.isPending}
            >
              {createProductMutation.isPending ? 'Guardando...' : 'Registrar producto'}
            </button>
            {productError ? <p className="text-danger">{productError}</p> : null}
            {productFeedback ? <p className="text-success">{productFeedback}</p> : null}
          </form>
        </div>
        <div className="card">
          <h3>Registrar almacen</h3>
          <form className="stack gap-md" onSubmit={handleWarehouseSubmit}>
            <label className="field">
              <span>Nombre</span>
              <input
                required
                value={warehouseForm.name}
                onChange={(event) =>
                  setWarehouseForm((prev) => ({ ...prev, name: event.target.value }))
                }
              />
            </label>
            <label className="field">
              <span>Ubicacion</span>
              <input
                value={warehouseForm.location}
                onChange={(event) =>
                  setWarehouseForm((prev) => ({ ...prev, location: event.target.value }))
                }
              />
            </label>
            <button
              className="button button--secondary"
              type="submit"
              disabled={createWarehouseMutation.isPending}
            >
              {createWarehouseMutation.isPending ? 'Guardando...' : 'Registrar almacen'}
            </button>
            {warehouseError ? <p className="text-danger">{warehouseError}</p> : null}
            {warehouseFeedback ? <p className="text-success">{warehouseFeedback}</p> : null}
          </form>
        </div>
      </div>
    </div>
  );
};

export default InventoryPage;
