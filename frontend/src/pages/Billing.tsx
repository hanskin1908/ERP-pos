import { type FormEvent, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { fetchInvoices, recordPayment } from '../api/services';
import { formatCurrency, formatDate } from '../utils/format';

const BillingPage = () => {
  const queryClient = useQueryClient();
  const [payment, setPayment] = useState({
    invoiceId: '',
    amount: 0,
    method: 'TRANSFER' as const
  });

  const invoicesQuery = useQuery({
    queryKey: ['invoices'],
    queryFn: fetchInvoices
  });

  const invoicesSummary = useMemo(() => {
    if (!invoicesQuery.data) {
      return [];
    }

    return invoicesQuery.data.map((invoice) => {
      const paid = invoice.payments.reduce(
        (acc, item) => acc + Number(item.amount ?? 0),
        0
      );
      const outstanding = Number(invoice.amount ?? 0) - paid;

      return {
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        customerName: invoice.salesOrder?.customer?.name ?? 'Sin cliente',
        issueDate: invoice.issueDate,
        dueDate: invoice.dueDate,
        status: invoice.status,
        total: Number(invoice.amount ?? 0),
        paid,
        outstanding: Math.max(outstanding, 0)
      };
    });
  }, [invoicesQuery.data]);

  const pendingInvoices = useMemo(
    () => invoicesSummary.filter((invoice) => invoice.outstanding > 0),
    [invoicesSummary]
  );

  const selectedInvoice = useMemo(
    () => invoicesSummary.find((invoice) => invoice.id === payment.invoiceId),
    [invoicesSummary, payment.invoiceId]
  );

  const paymentMutation = useMutation({
    mutationFn: recordPayment,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['invoices'] });
      setPayment({ invoiceId: '', amount: 0, method: 'TRANSFER' });
    }
  });

  const handleInvoiceChange = (invoiceId: string) => {
    const invoice = invoicesSummary.find((item) => item.id === invoiceId);
    setPayment((prev) => ({
      ...prev,
      invoiceId,
      amount: invoice ? invoice.outstanding : 0
    }));
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!payment.invoiceId) {
      return;
    }
    paymentMutation.mutate({
      invoiceId: payment.invoiceId,
      amount: Number(payment.amount),
      method: payment.method
    });
  };

  return (
    <div className="grid two-columns gap-xl">
      <div className="card">
        <div className="card__header">
          <h3>Registrar pago</h3>
        </div>
        <form className="stack gap-md" onSubmit={handleSubmit}>
          <label className="field">
            <span>Factura</span>
            <select
              required
              value={payment.invoiceId}
              onChange={(event) => handleInvoiceChange(event.target.value)}
            >
              <option value="">Selecciona una factura pendiente</option>
              {pendingInvoices.map((invoice) => (
                <option key={invoice.id} value={invoice.id}>
                  {invoice.invoiceNumber} · {invoice.customerName} · Pendiente:{' '}
                  {formatCurrency(invoice.outstanding)}
                </option>
              ))}
            </select>
            {invoicesQuery.isLoading ? (
              <span className="text-muted">Cargando facturas...</span>
            ) : invoicesQuery.isError ? (
              <span className="text-danger">No se pudieron cargar las facturas.</span>
            ) : pendingInvoices.length === 0 ? (
              <span className="text-muted">No hay facturas pendientes de pago.</span>
            ) : null}
          </label>
          {selectedInvoice ? (
            <div className="metric">
              <div className="metric__label">Pendiente actual</div>
              <div className="metric__value">{formatCurrency(selectedInvoice.outstanding)}</div>
              <div className="text-muted">
                Total: {formatCurrency(selectedInvoice.total)} · Pagado:{' '}
                {formatCurrency(selectedInvoice.paid)}
              </div>
            </div>
          ) : null}
          <label className="field">
            <span>Monto</span>
            <input
              type="number"
              min={0}
              required
              value={payment.amount}
              onChange={(event) =>
                setPayment((prev) => ({ ...prev, amount: Number(event.target.value) }))
              }
            />
          </label>
          <label className="field">
            <span>Método</span>
            <select
              value={payment.method}
              onChange={(event) =>
                setPayment((prev) => ({
                  ...prev,
                  method: event.target.value as typeof prev.method
                }))
              }
            >
              <option value="TRANSFER">Transferencia</option>
              <option value="CARD">Tarjeta</option>
              <option value="CASH">Efectivo</option>
            </select>
          </label>
          <button
            className="button button--primary"
            type="submit"
            disabled={paymentMutation.isPending || !payment.invoiceId}
          >
            {paymentMutation.isPending ? 'Registrando...' : 'Registrar pago'}
          </button>
          {paymentMutation.isError ? (
            <p className="text-danger">No se pudo registrar el pago.</p>
          ) : null}
          {paymentMutation.isSuccess ? (
            <p className="text-success">Pago registrado correctamente.</p>
          ) : null}
        </form>
      </div>
      <div className="card">
        <div className="card__header">
          <h3>Registro de facturas</h3>
          <span className="pill">{invoicesSummary.length}</span>
        </div>
        {invoicesQuery.isLoading ? (
          <p>Cargando facturas...</p>
        ) : invoicesQuery.isError ? (
          <p className="text-danger">No fue posible cargar las facturas.</p>
        ) : invoicesSummary.length === 0 ? (
          <p className="text-muted">Aún no se han emitido facturas.</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Factura</th>
                  <th>Cliente</th>
                  <th>Estado</th>
                  <th>Emitida</th>
                  <th>Vence</th>
                  <th>Total</th>
                  <th>Cobrado</th>
                  <th>Pendiente</th>
                </tr>
              </thead>
              <tbody>
                {invoicesSummary.map((invoice) => (
                  <tr key={invoice.id}>
                    <td>{invoice.invoiceNumber}</td>
                    <td>{invoice.customerName}</td>
                    <td>
                      <span className="badge">{invoice.status}</span>
                    </td>
                    <td>{formatDate(invoice.issueDate)}</td>
                    <td>{invoice.dueDate ? formatDate(invoice.dueDate) : '—'}</td>
                    <td>{formatCurrency(invoice.total)}</td>
                    <td>{formatCurrency(invoice.paid)}</td>
                    <td>{formatCurrency(invoice.outstanding)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default BillingPage;
