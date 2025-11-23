import apiClient from './client';

export interface PermissionDefinition {
  id: string;
  name: string;
  label: string;
  description?: string | null;
}

export interface RoleSummary {
  id: string;
  name: string;
  label: string;
  description?: string;
}

export interface LoginResponse {
  token: string;
  user: {
    id: string;
    email: string;
    name: string;
    role: 'admin' | 'manager' | 'analyst' | 'viewer';
    createdAt?: string;
    permissions: string[];
    roles: RoleSummary[];
  };
}

export interface RoleDefinition extends RoleSummary {
  permissions: PermissionDefinition[];
}

export interface UserAuthorizationSummary {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'manager' | 'analyst' | 'viewer';
  createdAt: string;
  assignedRoles: RoleSummary[];
  permissions: string[];
}

export interface SecurityAlert {
  id: string;
  userId?: string | null;
  email?: string | null;
  action: string;
  recentAttempts: number;
  windowMinutes: number;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  message?: string | null;
  metadata?: Record<string, unknown> | null;
  acknowledgedAt?: string | null;
  createdAt: string;
}

export interface DashboardMetrics {
  customers: number;
  suppliers: number;
  openSalesOrders: number;
  finance: {
    totalInvoiced: number;
    totalCollected: number;
    outstanding: number;
  };
  inventoryValue: number;
  topProducts: Array<{
    product?: {
      id: string;
      name: string;
      sku: string;
    };
    quantity: number;
  }>;
}

export interface InventoryStock {
  id: string;
  quantity: number;
  product: {
    id: string;
    name: string;
    sku: string;
  };
  warehouse: {
    id: string;
    name: string;
  };
}

export interface Product {
  id: string;
  sku: string;
  name: string;
  description?: string | null;
  unitPrice: number | string;
  supplier?: {
    id: string;
    name: string;
  } | null;
  createdAt?: string;
}

export interface Warehouse {
  id: string;
  name: string;
  location?: string;
}

export interface Supplier {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  taxId?: string;
  address?: string;
}

export interface InvoicePayment {
  id: string;
  amount: number;
  method: 'CASH' | 'TRANSFER' | 'CARD';
  receivedAt: string;
}

export interface Invoice {
  id: string;
  invoiceNumber: string;
  issueDate: string;
  dueDate: string | null;
  amount: number;
  status: 'PENDING' | 'PAID' | 'OVERDUE' | 'CANCELLED';
  salesOrder?: {
    id: string;
    orderNumber: string;
    customer?: {
      id: string;
      name: string;
    } | null;
  } | null;
  payments: InvoicePayment[];
}

export interface InventoryMovementInput {
  productId: string;
  warehouseId: string;
  quantity: number;
  type: 'INBOUND' | 'OUTBOUND' | 'ADJUSTMENT';
  reason?: string;
  referenceId?: string;
  adjustedQuantity?: number;
}

export interface SalesOrder {
  id: string;
  orderNumber: string;
  status: 'DRAFT' | 'CONFIRMED' | 'FULFILLED' | 'CANCELLED';
  issuedAt: string | null;
  dueAt: string | null;
  totalAmount: number;
  customer: {
    id: string;
    name: string;
  };
  items: Array<{
    id: string;
    quantity: number;
    unitPrice: number;
    product: {
      id: string;
      name: string;
      sku: string;
    };
  }>;
  invoices: Invoice[];
}

export interface SalesOrderItemInput {
  productId: string;
  quantity: number;
  unitPrice?: number;
  discountPct?: number;
}

export interface PurchaseOrder {
  id: string;
  orderNumber: string;
  status: 'DRAFT' | 'SENT' | 'RECEIVED' | 'CANCELLED';
  expectedAt: string | null;
  totalAmount: number;
  supplier: {
    id: string;
    name: string;
  };
  items: Array<{
    id: string;
    quantity: number;
    unitPrice: number;
    product: {
      id: string;
      name: string;
      sku: string;
    };
  }>;
}

export interface FinanceSummary {
  totalInvoiced: number;
  totalCollected: number;
  outstanding: number;
}

export interface LedgerEntry {
  id: string;
  reference: string | null;
  type: 'CREDIT' | 'DEBIT';
  amount: number;
  currency: string;
  postedAt: string;
  memo: string | null;
  user: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export interface Customer {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  taxId?: string;
  address?: string;
  createdAt: string;
  salesOrders: Array<{
    id: string;
    orderNumber: string;
    totalAmount: number;
  }>;
  interactions: Interaction[];
}

export interface Interaction {
  id: string;
  subject: string;
  notes?: string;
  channel: 'EMAIL' | 'PHONE' | 'MEETING' | 'NOTE';
  scheduledAt?: string;
  createdAt: string;
  user?: {
    id: string;
    name: string;
  } | null;
  customer?: {
    id: string;
    name: string;
  } | null;
}

export const login = async (email: string, password: string) => {
  const { data } = await apiClient.post<LoginResponse>('/api/auth/login', {
    email,
    password
  });
  return data;
};

export const fetchProfile = async () => {
  const { data } = await apiClient.get<LoginResponse['user']>('/api/auth/me');
  return data;
};

export const fetchPermissionsCatalog = async () => {
  const { data } = await apiClient.get<PermissionDefinition[]>('/api/auth/permissions');
  return data;
};

export const fetchRoleDefinitions = async () => {
  const { data } = await apiClient.get<RoleDefinition[]>('/api/auth/roles');
  return data;
};

export const createRoleDefinition = async (payload: {
  name: string;
  label: string;
  description?: string;
  permissions?: string[];
}) => {
  const { data } = await apiClient.post<RoleDefinition>('/api/auth/roles', payload);
  return data;
};

export const updateRoleDefinition = async (
  roleId: string,
  payload: { label?: string; description?: string; permissions?: string[] }
) => {
  const { data } = await apiClient.put<RoleDefinition>(`/api/auth/roles/${roleId}`, payload);
  return data;
};

export const fetchUsersWithRoles = async () => {
  const { data } = await apiClient.get<UserAuthorizationSummary[]>('/api/auth/users');
  return data;
};

export const assignRolesToUser = async (userId: string, roleIds: string[]) => {
  const { data } = await apiClient.put<{
    userId: string;
    permissions: string[];
    roles: RoleSummary[];
  }>(`/api/auth/users/${userId}/roles`, { roleIds });
  return data;
};

export const fetchDashboardMetrics = async (params?: { from?: string; to?: string }) => {
  const { data } = await apiClient.get<DashboardMetrics>('/api/reporting/dashboard', {
    params
  });
  return data;
};

export const fetchInventoryStock = async () => {
  const { data } = await apiClient.get<InventoryStock[]>('/api/inventory/stock');
  return data;
};

export const fetchProducts = async () => {
  const { data } = await apiClient.get<Product[]>('/api/inventory/products');
  return data;
};

export const createProduct = async (payload: {
  sku: string;
  name: string;
  description?: string;
  unitPrice: number;
  supplierId?: string;
}) => {
  const { data } = await apiClient.post('/api/inventory/products', payload);
  return data;
};

export const fetchWarehouses = async () => {
  const { data } = await apiClient.get<Warehouse[]>('/api/inventory/warehouses');
  return data;
};

export const createWarehouse = async (payload: { name: string; location?: string }) => {
  const { data } = await apiClient.post('/api/inventory/warehouses', payload);
  return data;
};

export const createInventoryMovement = async (payload: InventoryMovementInput) => {
  const { data } = await apiClient.post('/api/inventory/movements', payload);
  return data;
};

export const fetchSalesOrders = async () => {
  const { data } = await apiClient.get<SalesOrder[]>('/api/sales/orders');
  return data;
};

export const createSalesOrder = async (payload: {
  customerId: string;
  issuedAt?: string;
  dueAt?: string;
  items: SalesOrderItemInput[];
}) => {
  const { data } = await apiClient.post('/api/sales/orders', payload);
  return data;
};

export const updateSalesOrderStatus = async (orderId: string, status: SalesOrder['status']) => {
  const { data } = await apiClient.patch(`/api/sales/orders/${orderId}/status`, { status });
  return data;
};

export const createInvoice = async (orderId: string, payload: { issueDate?: string; dueDate?: string }) => {
  const { data } = await apiClient.post(`/api/sales/orders/${orderId}/invoices`, payload);
  return data;
};

export const fetchInvoices = async () => {
  const { data } = await apiClient.get<Invoice[]>('/api/sales/invoices');
  return data;
};

export const fetchPurchaseOrders = async () => {
  const { data } = await apiClient.get<PurchaseOrder[]>('/api/procurement/orders');
  return data;
};

export interface PurchaseOrderItemInput {
  productId: string;
  quantity: number;
  unitPrice: number;
}

export const createPurchaseOrder = async (payload: {
  supplierId: string;
  expectedAt?: string;
  items: PurchaseOrderItemInput[];
}) => {
  const { data } = await apiClient.post('/api/procurement/orders', payload);
  return data;
};

export const updatePurchaseOrderStatus = async (
  orderId: string,
  status: PurchaseOrder['status']
) => {
  const { data } = await apiClient.patch(`/api/procurement/orders/${orderId}/status`, { status });
  return data;
};

export const receivePurchaseOrder = async (orderId: string, payload: { warehouseId: string }) => {
  const { data } = await apiClient.post(`/api/procurement/orders/${orderId}/receive`, payload);
  return data;
};

export const fetchSuppliers = async () => {
  const { data } = await apiClient.get<Supplier[]>('/api/procurement/suppliers');
  return data;
};

export const createSupplier = async (payload: {
  name: string;
  email?: string;
  phone?: string;
  taxId?: string;
  address?: string;
}) => {
  const { data } = await apiClient.post('/api/procurement/suppliers', payload);
  return data;
};

export const fetchFinanceSummary = async (params?: { from?: string; to?: string }) => {
  const { data } = await apiClient.get<FinanceSummary>('/api/finance/summary', { params });
  return data;
};

export const fetchLedgerEntries = async (params?: { from?: string; to?: string }) => {
  const { data } = await apiClient.get<LedgerEntry[]>('/api/finance/ledger', { params });
  return data;
};

export const recordPayment = async (payload: {
  invoiceId: string;
  amount: number;
  method: 'CASH' | 'TRANSFER' | 'CARD';
}) => {
  const { data } = await apiClient.post('/api/finance/payments', payload);
  return data;
};

export const fetchCustomers = async () => {
  const { data } = await apiClient.get<Customer[]>('/api/crm/customers');
  return data;
};

export const createCustomer = async (payload: {
  name: string;
  email?: string;
  phone?: string;
  taxId?: string;
  address?: string;
}) => {
  const { data } = await apiClient.post('/api/crm/customers', payload);
  return data;
};

export const fetchInteractions = async (customerId?: string) => {
  const { data } = await apiClient.get<Interaction[]>('/api/crm/interactions', {
    params: customerId ? { customerId } : undefined
  });
  return data;
};

export const logInteraction = async (payload: {
  customerId?: string;
  channel: 'EMAIL' | 'PHONE' | 'MEETING' | 'NOTE';
  subject: string;
  notes?: string;
  scheduledAt?: string;
}) => {
  const { data } = await apiClient.post('/api/crm/interactions', payload);
  return data;
};

export const fetchSecurityAlerts = async (includeAcknowledged = false) => {
  const { data } = await apiClient.get<SecurityAlert[]>('/api/auth/security/alerts', {
    params: includeAcknowledged ? { includeAcknowledged: 'true' } : undefined
  });
  return data;
};

export const acknowledgeSecurityAlert = async (alertId: string) => {
  const { data } = await apiClient.post<SecurityAlert>(
    `/api/auth/security/alerts/${alertId}/acknowledge`
  );
  return data;
};
