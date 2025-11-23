export const formatCurrency = (value: number, currency = 'USD') =>
  new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2
  }).format(value);

export const formatDate = (value?: string | null) => {
  if (!value) {
    return '—';
  }
  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'medium',
    timeStyle: 'short'
  }).format(new Date(value));
};
