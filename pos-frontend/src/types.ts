export type PaymentMethod = 'CASH' | 'TRANSFER' | 'CARD';

export interface RoleSummary {
  id: string;
  name: string;
  label: string;
  description?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'manager' | 'analyst' | 'viewer';
  permissions: string[];
  roles: RoleSummary[];
  createdAt?: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export interface WarehouseSummary {
  id: string;
  name: string;
}

export interface TerminalSessionSummary {
  id: string;
  openedAt: string;
  user: Pick<AuthUser, 'id' | 'name' | 'email'>;
  openingNote?: string | null;
  closingNote?: string | null;
  status?: 'OPEN' | 'CLOSED' | 'FORCE_CLOSED';
  salesCount?: number;
}

export interface PosTerminal {
  id: string;
  code: string;
  label?: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'MAINTENANCE' | 'RETIRED';
  isPrimary: boolean;
  warehouse?: WarehouseSummary | null;
  sessions: TerminalSessionSummary[];
}

export interface CashMovement {
  type: 'IN' | 'OUT';
  amount: number;
  note?: string | null;
}

export interface PosSession {
  id: string;
  terminalId: string;
  userId: string;
  openedAt: string;
  closedAt?: string | null;
  status: 'OPEN' | 'CLOSED' | 'FORCE_CLOSED';
  openingFloat?: number | null;
  closingFloat?: number | null;
  openingNote?: string | null;
  closingNote?: string | null;
  expectedCash?: number | null;
  cashDiff?: number | null;
  manualCashIn?: number | null;
  manualCashOut?: number | null;
  cashTolerance?: number | null;
  netSales?: number | null;
  taxTotal?: number | null;
  refundTotal?: number | null;
  paymentsBreakdown?: Record<string, number> | null;
  tipsBreakdown?: Record<string, number> | null;
  refundsBreakdown?: Record<string, number> | null;
  totalTips?: number | null;
  closingCashMovements?: CashMovement[] | null;
  forceClosedReason?: string | null;
  closedBy?: Pick<AuthUser, 'id' | 'name' | 'email'> | null;
  terminal: Pick<PosTerminal, 'id' | 'code' | 'label'>;
  user: Pick<AuthUser, 'id' | 'name' | 'email'>;
  salesCount?: number;
}

export interface ProductSummary {
  id: string;
  name: string;
  sku: string;
  unitPrice?: number | null;
}

export interface CustomerSummary {
  id: string;
  name: string;
}

export interface PosSaleItem {
  id: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  discountAmount: number;
  lineTotal: number;
  product?: ProductSummary;
}

export interface PosPayment {
  id: string;
  method: PaymentMethod;
  amount: number;
  tipAmount: number;
  currencyCode?: string | null;
  exchangeRate?: number | null;
  receivedAt: string;
  reference?: string | null;
}

export interface PosSaleReturnItemSummary {
  id?: string;
  saleItemId: string;
  quantity: number;
  lineNet?: number;
  lineTax?: number;
  lineTotal?: number;
}

export interface PosSaleReturnSummary {
  id: string;
  refundAmount: number;
  netAmount?: number;
  taxAmount?: number;
  refundMethod: PaymentMethod;
  createdAt?: string;
  items: PosSaleReturnItemSummary[];
}

export interface PosSale {
  id: string;
  receiptNumber: string;
  occurredAt: string;
  netAmount: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  session: {
    id: string;
    openedAt: string;
    closedAt?: string | null;
    status: 'OPEN' | 'CLOSED' | 'FORCE_CLOSED';
    terminal: Pick<PosTerminal, 'id' | 'code'>;
  };
  customer?: CustomerSummary | null;
  items: PosSaleItem[];
  payments: PosPayment[];
  returns?: PosSaleReturnSummary[];
}

export interface PosPreSaleItem {
  id: string;
  productId: string;
  quantity: number;
  unitPrice: number;
  discountPct: number;
  product?: ProductSummary;
}

export interface PosPreSale {
  id: string;
  orderNumber: string;
  customer: CustomerSummary;
  totalAmount: number;
  createdAt: string;
  updatedAt: string;
  items: PosPreSaleItem[];
}

export interface PosReturnItem {
  id: string;
  saleItemId: string;
  quantity: number;
  unitNet: number;
  lineNet: number;
  lineTax: number;
  lineTotal: number;
}

export interface PosReturn extends Omit<PosSaleReturnSummary, 'items'> {
  saleId: string;
  sessionId: string;
  note?: string | null;
  reference?: string | null;
  createdAt: string;
  items: PosReturnItem[];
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

export interface ApiError extends Error {
  status?: number;
  details?: unknown;
}
