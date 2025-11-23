import { useQuery } from '@tanstack/react-query';

import { fetchFinanceSummary, fetchLedgerEntries } from '../api/services';
import { formatCurrency, formatDate } from '../utils/format';

const FinancePage = () => {
  const summaryQuery = useQuery({
    queryKey: ['finance-summary'],
    queryFn: () => fetchFinanceSummary()
  });

  const ledgerQuery = useQuery({
    queryKey: ['ledger-entries'],
    queryFn: () => fetchLedgerEntries()
  });

  return (
    <div className="card">
      <div className="card__header">
        <h3>Resumen financiero</h3>
      </div>
      {summaryQuery.isLoading ? (
        <p>Cargando resumen...</p>
      ) : summaryQuery.isError ? (
        <p className="text-danger">No fue posible cargar el resumen.</p>
      ) : summaryQuery.data ? (
        <div className="grid finance">
          <div className="metric metric--highlight">
            <span className="metric__label">Facturado</span>
            <span className="metric__value">
              {formatCurrency(summaryQuery.data.totalInvoiced)}
            </span>
          </div>
          <div className="metric metric--highlight">
            <span className="metric__label">Cobrado</span>
            <span className="metric__value">
              {formatCurrency(summaryQuery.data.totalCollected)}
            </span>
          </div>
          <div className="metric metric--highlight">
            <span className="metric__label">Pendiente</span>
            <span className="metric__value">
              {formatCurrency(summaryQuery.data.outstanding)}
            </span>
          </div>
        </div>
      ) : null}
      <div className="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Referencia</th>
              <th>Tipo</th>
              <th>Monto</th>
              <th>Detalle</th>
            </tr>
          </thead>
          <tbody>
            {ledgerQuery.isLoading ? (
              <tr>
                <td colSpan={5}>Cargando libro mayor...</td>
              </tr>
            ) : ledgerQuery.isError ? (
              <tr>
                <td colSpan={5} className="text-danger">
                  Error al cargar el libro mayor.
                </td>
              </tr>
            ) : ledgerQuery.data?.length ? (
              ledgerQuery.data.map((entry) => (
                <tr key={entry.id}>
                  <td>{formatDate(entry.postedAt)}</td>
                  <td>{entry.reference ?? '—'}</td>
                  <td>
                    <span className={`badge badge--${entry.type === 'CREDIT' ? 'success' : 'info'}`}>
                      {entry.type}
                    </span>
                  </td>
                  <td>{formatCurrency(entry.amount, entry.currency)}</td>
                  <td>
                    {entry.memo ?? '—'}
                    {entry.user ? (
                      <div className="text-muted">Registrado por {entry.user.name}</div>
                    ) : null}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={5} className="text-muted">
                  No hay movimientos registrados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default FinancePage;
