import type {
  AuthResponse,
  AuthUser,
  CustomerSummary,
  PaymentMethod,
  PosPreSale,
  PosReturn,
  PosSale,
  PosSession,
  PosTerminal,
  ProductSummary,
  WarehouseSummary
} from './types';

declare global {
  interface Window {
    __APP_CONFIG__?: {
      API_BASE_URL?: string;
    };
  }
}

const runtimeConfig =
  typeof window !== 'undefined' ? window.__APP_CONFIG__ : undefined;

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ??
  runtimeConfig?.API_BASE_URL ??
  'http://127.0.0.1:3999/api';

const jsonHeaders = {
  'Content-Type': 'application/json'
};

interface RequestOptions {
  method?: string;
  token?: string;
  body?: unknown;
  signal?: AbortSignal;
}

interface RawPosSale {
  id: string;
  receiptNumber: string;
  occurredAt: string;
  netAmount: number | string;
  taxAmount: number | string;
  discountAmount: number | string;
  totalAmount: number | string;
  session: {
    id: string;
    openedAt: string;
    closedAt?: string | null;
    status: 'OPEN' | 'CLOSED' | 'FORCE_CLOSED';
    terminal: Pick<PosTerminal, 'id' | 'code'>;
  };
  customer?: CustomerSummary | null;
  items: Array<{
    id: string;
    productId: string;
    quantity: number;
    unitPrice: number | string;
    discountAmount: number | string;
    lineTotal: number | string;
    product?: ProductSummary;
  }>;
  payments: Array<{
    id: string;
    method: PaymentMethod;
    amount: number | string;
    tipAmount?: number | string | null;
    currencyCode?: string | null;
    exchangeRate?: number | string | null;
    receivedAt: string;
    reference?: string | null;
  }>;
  returns?: RawPosSaleReturnSummary[];
}

interface RawPosReturnItemSummary {
  id: string;
  saleItemId: string;
  quantity: number;
  lineNet: number | string;
  lineTax: number | string;
  lineTotal: number | string;
}

interface RawPosSaleReturnSummary {
  id: string;
  refundAmount: number | string;
  netAmount: number | string;
  taxAmount: number | string;
  refundMethod: PaymentMethod;
  createdAt: string;
  items: RawPosReturnItemSummary[];
}

interface RawPosPreSale {
  id: string;
  orderNumber: string;
  createdAt: string;
  updatedAt: string;
  totalAmount: number | string;
  customer: CustomerSummary;
  items: Array<{
    id: string;
    productId: string;
    quantity: number;
    unitPrice: number | string;
    discountPct: number | string;
    product?: ProductSummary;
  }>;
}

const normalizeSale = (sale: RawPosSale): PosSale => ({
  ...sale,
  totalAmount: Number(sale.totalAmount),
  netAmount: Number(sale.netAmount),
  taxAmount: Number(sale.taxAmount),
  discountAmount: Number(sale.discountAmount),
  session: {
    id: sale.session.id,
    openedAt: sale.session.openedAt,
    closedAt: sale.session.closedAt ?? null,
    status: sale.session.status,
    terminal: sale.session.terminal
  },
  items: sale.items.map((item) => ({
    ...item,
    unitPrice: Number(item.unitPrice),
    discountAmount: Number(item.discountAmount),
    lineTotal: Number(item.lineTotal)
  })),
  payments: sale.payments.map((payment) => ({
    ...payment,
    amount: Number(payment.amount),
    tipAmount: Number(payment.tipAmount ?? 0),
    exchangeRate:
      payment.exchangeRate !== null && payment.exchangeRate !== undefined
        ? Number(payment.exchangeRate)
        : null
  })),
  returns: sale.returns
    ? sale.returns.map((posReturn) => ({
        ...posReturn,
        refundAmount: Number(posReturn.refundAmount),
        netAmount: Number(posReturn.netAmount),
        taxAmount: Number(posReturn.taxAmount),
        items: posReturn.items.map((item) => ({
          ...item,
          lineNet: Number(item.lineNet),
          lineTax: Number(item.lineTax),
          lineTotal: Number(item.lineTotal)
        }))
      }))
    : []
});

const normalizePreSale = (preSale: RawPosPreSale): PosPreSale => ({
  ...preSale,
  totalAmount: Number(preSale.totalAmount),
  items: preSale.items.map((item) => ({
    ...item,
    unitPrice: Number(item.unitPrice),
    discountPct: Number(item.discountPct)
  }))
});

const buildHeaders = (token?: string) => {
  if (!token) {
    return jsonHeaders;
  }
  return {
    ...jsonHeaders,
    Authorization: `Bearer ${token}`
  };
};

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers: buildHeaders(options.token),
    body:
      options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
    signal: options.signal
  });

  if (!response.ok) {
    const message = await response.text();
    const error = new Error(message || 'Request failed');
    (error as Error & { status?: number }).status = response.status;
    throw error;
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export interface LoginInput {
  email: string;
  password: string;
}

export const login = (payload: LoginInput) =>
  request<AuthResponse>('/auth/login', {
    method: 'POST',
    body: payload
  });

export const fetchProfile = (token: string) =>
  request<AuthUser>('/auth/me', {
    method: 'GET',
    token
  });

export const fetchTerminals = (token: string) =>
  request<PosTerminal[]>('/pos/terminals', {
    token
  });

export const fetchWarehouses = (token: string) =>
  request<WarehouseSummary[]>('/inventory/warehouses', {
    token
  }).then((warehouses) =>
    warehouses.map((warehouse) => ({
      id: warehouse.id,
      name: warehouse.name
    }))
  );

export interface CreateTerminalPayload {
  code: string;
  label?: string;
  warehouseId?: string;
  isPrimary?: boolean;
}

export const createTerminal = (token: string, payload: CreateTerminalPayload) =>
  request<PosTerminal>('/pos/terminals', {
    method: 'POST',
    token,
    body: payload
  });

export const createTerminalSession = (
  token: string,
  payload: { terminalId: string; openingFloat?: number; note?: string }
) =>
  request<PosSession>('/pos/sessions', {
    method: 'POST',
    token,
    body: payload
  });

export interface CloseSessionPayload {
  closingFloat: number;
  cashInAdjustments?: number;
  cashOutAdjustments?: number;
  tolerance?: number;
  note?: string;
  cashMovements?: Array<{
    type: 'IN' | 'OUT';
    amount: number;
    note?: string;
  }>;
}

export const closeTerminalSession = (
  token: string,
  sessionId: string,
  payload: CloseSessionPayload
) =>
  request<PosSession>(`/pos/sessions/${sessionId}/close`, {
    method: 'POST',
    token,
    body: payload
  });

export interface ForceCloseSessionPayload extends CloseSessionPayload {
  reason: string;
}

export const forceCloseTerminalSession = (
  token: string,
  sessionId: string,
  payload: ForceCloseSessionPayload
) =>
  request<PosSession>(`/pos/sessions/${sessionId}/force-close`, {
    method: 'POST',
    token,
    body: payload
  });

export const reopenTerminalSession = (
  token: string,
  sessionId: string,
  payload?: { note?: string }
) =>
  request<PosSession>(`/pos/sessions/${sessionId}/reopen`, {
    method: 'POST',
    token,
    body: payload
  });

export const fetchOpenSessions = (token: string) =>
  request<PosSession[]>('/pos/sessions?onlyOpen=true', {
    token
  });

export interface ListSessionsParams {
  terminalId?: string;
  status?: 'OPEN' | 'CLOSED' | 'FORCE_CLOSED';
  userId?: string;
  from?: string;
  to?: string;
}

export const fetchSessions = (token: string, params: ListSessionsParams = {}) => {
  const search = new URLSearchParams();
  if (params.terminalId) search.set('terminalId', params.terminalId);
  if (params.status) search.set('status', params.status);
  if (params.userId) search.set('userId', params.userId);
  if (params.from) search.set('from', params.from);
  if (params.to) search.set('to', params.to);
  const query = search.toString();
  const path = query ? `/pos/sessions?${query}` : '/pos/sessions';
  return request<PosSession[]>(path, { token });
};

export const fetchRecentSales = (token: string, limit = 20) =>
  request<RawPosSale[]>(`/pos/sales?limit=${limit}`, {
    token
  }).then((sales) => sales.map(normalizeSale));

export const fetchSaleByReceiptNumber = async (token: string, receiptNumber: string) => {
  const search = new URLSearchParams();
  search.set('receiptNumber', receiptNumber.trim());
  search.set('limit', '1');
  const sales = await request<RawPosSale[]>(`/pos/sales?${search.toString()}`, {
    token
  });
  if (!sales.length) {
    return null;
  }
  return normalizeSale(sales[0]);
};

export const fetchPreSales = (token: string, limit = 50) =>
  request<RawPosPreSale[]>(`/pos/pre-sales?limit=${limit}`, {
    token
  }).then((orders) => orders.map(normalizePreSale));

export const fetchProducts = (token: string) =>
  request<ProductSummary[]>('/inventory/products', {
    token
  }).then((products) =>
    products.map((product) => ({
      id: product.id,
      name: product.name,
      sku: product.sku,
      unitPrice: Number(product.unitPrice ?? 0)
    }))
  );

export const fetchCustomers = (token: string) =>
  request<CustomerSummary[]>('/crm/customers', {
    token
  });

export interface CreateSalePayload {
  sessionId: string;
  customerId?: string;
  salesOrderId?: string;
  createSalesOrder?: boolean;
  items: Array<{
    productId: string;
    quantity: number;
    unitPrice?: number;
    discountAmount?: number;
  }>;
  payments: Array<{
    method: 'CASH' | 'TRANSFER' | 'CARD';
    amount: number;
    tipAmount?: number;
    currencyCode?: string;
    exchangeRate?: number;
    reference?: string;
  }>;
  taxRatePct?: number;
  taxAmount?: number;
  manualReceiptNumber?: string;
}

export const createSale = (token: string, payload: CreateSalePayload) =>
  request<RawPosSale>('/pos/sales', {
    method: 'POST',
    token,
    body: payload
  }).then(normalizeSale);

export const fetchSaleById = (token: string, saleId: string, options: { includeClosed?: boolean } = {}) => {
  const query = options.includeClosed ? '?includeClosed=true' : '';
  return request<RawPosSale>(`/pos/sales/${saleId}${query}`, {
    token
  }).then(normalizeSale);
};

export interface FetchReturnsParams {
  sessionId?: string;
  saleId?: string;
  limit?: number;
}

export const fetchReturns = (token: string, params: FetchReturnsParams = {}) => {
  const search = new URLSearchParams();
  if (params.sessionId) search.set('sessionId', params.sessionId);
  if (params.saleId) search.set('saleId', params.saleId);
  if (params.limit) search.set('limit', String(params.limit));
  const query = search.toString();
  const path = query ? `/pos/returns?${query}` : '/pos/returns';
  return request<RawPosReturn[]>(path, { token }).then((returns) => returns.map(normalizeReturn));
};

export interface CreateReturnPayload {
  sessionId: string;
  saleId: string;
  refundMethod: PaymentMethod;
  refundAmount?: number;
  note?: string;
  reference?: string;
  items: Array<{
    saleItemId: string;
    quantity: number;
  }>;
}

export const createReturn = (token: string, payload: CreateReturnPayload) =>
  request<RawPosReturn>('/pos/returns', {
    method: 'POST',
    token,
    body: payload
  }).then(normalizeReturn);
interface RawPosReturn {
  id: string;
  saleId: string;
  sessionId: string;
  refundMethod: PaymentMethod;
  refundAmount: number | string;
  netAmount: number | string;
  taxAmount: number | string;
  note?: string | null;
  reference?: string | null;
  createdAt: string;
  items: Array<{
    id: string;
    saleItemId: string;
    quantity: number;
    unitNet: number | string;
    lineNet: number | string;
    lineTax: number | string;
    lineTotal: number | string;
  }>;
  sale: {
    id: string;
    receiptNumber: string;
    occurredAt: string;
    sessionId: string;
  };
  session: {
    id: string;
    openedAt: string;
    terminal: Pick<PosTerminal, 'id' | 'code'>;
  };
}

const normalizeReturn = (posReturn: RawPosReturn): PosReturn => ({
  ...posReturn,
  refundAmount: Number(posReturn.refundAmount),
  netAmount: Number(posReturn.netAmount),
  taxAmount: Number(posReturn.taxAmount),
  items: posReturn.items.map((item) => ({
    ...item,
    unitNet: Number(item.unitNet),
    lineNet: Number(item.lineNet),
    lineTax: Number(item.lineTax),
    lineTotal: Number(item.lineTotal)
  }))
});
