import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { fetchDashboardMetrics } from '../api/services';
import { formatCurrency, formatDate } from '../utils/format';

const DashboardPage = () => {
  const [range, setRange] = useState<{ from?: string; to?: string }>({});

  const query = useQuery({
    queryKey: ['dashboard', range],
    queryFn: () => fetchDashboardMetrics(range),
    staleTime: 60_000
  });

  const finance = query.data?.finance;
  const metrics = useMemo(
    () => [
      { label: 'Clientes', value: query.data?.customers ?? 0 },
      { label: 'Proveedores', value: query.data?.suppliers ?? 0 },
      { label: 'Órdenes de venta abiertas', value: query.data?.openSalesOrders ?? 0 },
      {
        label: 'Valor inventario',
        value: query.data ? formatCurrency(query.data.inventoryValue) : '—'
      }
    ],
    [query.data]
  );

  const handleRangeChange = (field: 'from' | 'to', value: string) => {
    setRange((prev) => ({
      ...prev,
      [field]: value || undefined
    }));
  };

  return (
    <div className="stack gap-lg">
      <div className="card">
        <div className="card__header">
          <h3>Resumen general</h3>
          <div className="filters">
            <label>
              Desde
              <input
                type="date"
                value={range.from ?? ''}
                onChange={(event) => handleRangeChange('from', event.target.value)}
              />
            </label>
            <label>
              Hasta
              <input
                type="date"
                value={range.to ?? ''}
                onChange={(event) => handleRangeChange('to', event.target.value)}
              />
            </label>
          </div>
        </div>
        {query.isPending ? (
          <p>Cargando métricas...</p>
        ) : query.isError ? (
          <p className="text-danger">Error al cargar métricas. Intenta nuevamente.</p>
        ) : (
          <>
            <div className="grid metrics">
              {metrics.map((item) => (
                <div key={item.label} className="metric">
                  <span className="metric__label">{item.label}</span>
                  <span className="metric__value">{item.value}</span>
                </div>
              ))}
            </div>
            {finance ? (
              <div className="grid finance">
                <div className="metric metric--highlight">
                  <span className="metric__label">Facturado</span>
                  <span className="metric__value">{formatCurrency(finance.totalInvoiced)}</span>
                </div>
                <div className="metric metric--highlight">
                  <span className="metric__label">Cobrado</span>
                  <span className="metric__value">{formatCurrency(finance.totalCollected)}</span>
                </div>
                <div className="metric metric--highlight">
                  <span className="metric__label">Pendiente</span>
                  <span className="metric__value">{formatCurrency(finance.outstanding)}</span>
                </div>
              </div>
            ) : null}
            <div className="table-wrapper">
              <table>
                <thead>
                  <tr>
                    <th>Producto</th>
                    <th>SKU</th>
                    <th>Unidades vendidas</th>
                  </tr>
                </thead>
                <tbody>
                  {query.data?.topProducts?.length ? (
                    query.data.topProducts.map((item) => (
                      <tr key={item.product?.id ?? item.product?.sku ?? item.quantity}>
                        <td>{item.product?.name ?? 'Producto desconocido'}</td>
                        <td>{item.product?.sku ?? '—'}</td>
                        <td>{item.quantity}</td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={3} className="text-muted">
                        Aún no hay datos de ventas.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
      {query.data ? (
        <div className="card">
          <h3>Referencias rápidas</h3>
          <ul className="list">
            <li>Última actualización: {formatDate(new Date().toISOString())}</li>
            <li>
              Periodo consultado:{' '}
              {range.from || range.to ? `${range.from ?? 'inicio'} → ${range.to ?? 'hoy'}` : 'Total'}
            </li>
          </ul>
        </div>
      ) : null}
    </div>
  );
};

export default DashboardPage;
