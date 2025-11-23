import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

import {
  closeTerminalSession,
  createReturn,
  createSale,
  createTerminal,
  createTerminalSession,
  fetchCustomers,
  fetchOpenSessions,
  fetchSaleByReceiptNumber,
  fetchSaleById,
  fetchSessions,
  fetchProducts,
  fetchProfile,
  fetchRecentSales,
  fetchTerminals,
  forceCloseTerminalSession,
  login,
  reopenTerminalSession
} from './api';
import type { CloseSessionPayload, CreateReturnPayload, ListSessionsParams } from './api';
import type {
  AuthUser,
  CashMovement,
  CustomerSummary,
  PaymentMethod,
  PosSale,
  PosSession,
  PosTerminal,
  ProductSummary
} from './types';

import './App.css';
import kmcoreLogo from './assets/kmcore.png';

const STORAGE_KEY = 'erp-pos-token';
const DEFAULT_EMAIL = import.meta.env.VITE_POS_DEFAULT_EMAIL ?? '';
const DEFAULT_PASSWORD = import.meta.env.VITE_POS_DEFAULT_PASSWORD ?? '';
const DEFAULT_CASH_TOLERANCE = Number.parseFloat(import.meta.env.VITE_POS_CASH_TOLERANCE ?? '5') || 0;

interface SaleItemDraft {
  productId?: string;
  quantity: number;
  discountAmount: number;
  unitPrice?: number;
}

interface SalePaymentDraft {
  id: string;
  method: PaymentMethod;
  amount: string;
  tipAmount: string;
  currencyCode: string;
  exchangeRate: string;
  reference: string;
}

interface CashMovementDraft {
  id: string;
  type: 'IN' | 'OUT';
  amount: string;
  note: string;
}

interface CloseSummary {
  terminalCode: string;
  expectedCash: number;
  countedCash: number;
  difference: number;
  manualCashIn: number;
  manualCashOut: number;
  tolerance: number;
  withinTolerance: boolean;
  netSales: number;
  taxTotal: number;
  refundTotal: number;
  status: 'OPEN' | 'CLOSED' | 'FORCE_CLOSED';
  forceReason?: string | null;
  paymentsBreakdown: Record<string, number> | null;
  tipsBreakdown: Record<string, number> | null;
  refundsBreakdown: Record<string, number> | null;
  totalTips: number;
  movements: CashMovement[] | null;
  closedAt: string;
}

interface Totals {
  gross: number;
  discount: number;
  netBeforeTax: number;
  taxAmount: number;
  netAmount: number;
}

const emptySaleItem: SaleItemDraft = {
  productId: undefined,
  quantity: 1,
  discountAmount: 0,
  unitPrice: undefined
};

const createPaymentDraft = (overrides: Partial<SalePaymentDraft> = {}): SalePaymentDraft => ({
  id: generateId(),
  method: 'CASH',
  amount: '',
  tipAmount: '',
  currencyCode: '',
  exchangeRate: '',
  reference: '',
  ...overrides
});

const currencyFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'USD'
});

const formatCurrency = (value: number) => currencyFormatter.format(value);

const formatSessionStatus = (status: 'OPEN' | 'CLOSED' | 'FORCE_CLOSED') => {
  switch (status) {
    case 'OPEN':
      return 'Abierto';
    case 'FORCE_CLOSED':
      return 'Forzado';
    case 'CLOSED':
    default:
      return 'Cerrado';
  }
};


const generateId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

type PageKey = 'terminals' | 'open-session' | 'close-session' | 'returns' | 'new-sale' | 'history';

const menuSections: Array<{ id: PageKey; label: string }> = [
  { id: 'terminals', label: 'Terminales' },
  { id: 'open-session', label: 'Abrir turno' },
  { id: 'close-session', label: 'Cerrar turno' },
  { id: 'returns', label: 'Devoluciones' },
  { id: 'new-sale', label: 'Nueva venta' },
  { id: 'history', label: 'Historial' }
];

const calculateTotals = (items: SaleItemDraft[], taxRatePct: number): Totals => {
  const gross = items.reduce((acc, item) => {
    if (!item.productId || item.unitPrice === undefined) {
      return acc;
    }
    return acc + item.unitPrice * item.quantity;
  }, 0);

  const discount = items.reduce((acc, item) => acc + (item.discountAmount || 0), 0);
  const netBeforeTax = Math.max(gross - discount, 0);
  const taxAmount = netBeforeTax * (taxRatePct / 100);
  const netAmount = netBeforeTax + taxAmount;

  return { gross, discount, netBeforeTax, taxAmount, netAmount };
};

const looksLikeUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value.trim());

const App = () => {
  const [token, setToken] = useState<string | null>(() => localStorage.getItem(STORAGE_KEY));
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isInitializing, setIsInitializing] = useState(Boolean(token));
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const [terminals, setTerminals] = useState<PosTerminal[]>([]);
  const [sessions, setSessions] = useState<PosSession[]>([]);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [recentSales, setRecentSales] = useState<PosSale[]>([]);

  const [loginEmail, setLoginEmail] = useState(DEFAULT_EMAIL);
  const [loginPassword, setLoginPassword] = useState(DEFAULT_PASSWORD);

  const [selectedTerminal, setSelectedTerminal] = useState('');
  const [openingFloat, setOpeningFloat] = useState('0');
  const [openingNote, setOpeningNote] = useState('');

  const [saleSessionId, setSaleSessionId] = useState('');
  const [saleCustomerId, setSaleCustomerId] = useState('');
  const [saleItems, setSaleItems] = useState<SaleItemDraft[]>([{ ...emptySaleItem }]);
  const [saleTaxRatePct, setSaleTaxRatePct] = useState(12);
  const [salePayments, setSalePayments] = useState<SalePaymentDraft[]>(() => [createPaymentDraft()]);
  const [saleManualReceipt, setSaleManualReceipt] = useState('');
  const [saleCreateOrder, setSaleCreateOrder] = useState(false);

  const [expandedSaleId, setExpandedSaleId] = useState<string | null>(null);
  const [saleDetailsCache, setSaleDetailsCache] = useState<Record<string, PosSale>>({});
  const [saleDetailsLoadingId, setSaleDetailsLoadingId] = useState<string | null>(null);
  const [saleDetailsError, setSaleDetailsError] = useState<string | null>(null);

  const [sessionToClose, setSessionToClose] = useState<PosSession | null>(null);
  const sessionToCloseIdRef = useRef<string | null>(null);
  const saleDetailsBlockedRef = useRef<Set<string>>(new Set());
  const [closingFloat, setClosingFloat] = useState('');
  const [closingCashIn, setClosingCashIn] = useState('0');
  const [closingCashOut, setClosingCashOut] = useState('0');
  const [closingTolerance, setClosingTolerance] = useState(String(DEFAULT_CASH_TOLERANCE));
  const [closingNote, setClosingNote] = useState('');
  const [cashMovements, setCashMovements] = useState<CashMovementDraft[]>([]);
  const [closingSummary, setClosingSummary] = useState<CloseSummary | null>(null);
  const [closeMode, setCloseMode] = useState<'standard' | 'force'>('standard');
  const [forceCloseReason, setForceCloseReason] = useState('');

  const [historyFilters, setHistoryFilters] = useState({
    terminalId: '',
    status: '',
    userId: '',
    from: '',
    to: ''
  });
  const historyFiltersRef = useRef(historyFilters);
  const [historySessions, setHistorySessions] = useState<PosSession[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [returnSearchValue, setReturnSearchValue] = useState('');
  const [returnSale, setReturnSale] = useState<PosSale | null>(null);
  const [returnSessionId, setReturnSessionId] = useState('');
  const [returnSelections, setReturnSelections] = useState<Record<string, number>>({});
  const [returnRefundMethod, setReturnRefundMethod] = useState<PaymentMethod>('CASH');
  const [returnNote, setReturnNote] = useState('');
  const [returnReference, setReturnReference] = useState('');
  const [returnOverrideAmount, setReturnOverrideAmount] = useState('');
  const [isSearchingReturn, setIsSearchingReturn] = useState(false);
  const [isSubmittingReturn, setIsSubmittingReturn] = useState(false);
  const [returnFormError, setReturnFormError] = useState<string | null>(null);
  const [returnSuccessMessage, setReturnSuccessMessage] = useState<string | null>(null);
  const [activePage, setActivePage] = useState<PageKey>('terminals');

  const totals = useMemo(() => calculateTotals(saleItems, saleTaxRatePct || 0), [saleItems, saleTaxRatePct]);
  const userCanOverride = useMemo(
    () => Boolean(user && (user.role === 'admin' || user.permissions.includes('pos.sessions.override'))),
    [user]
  );
  const paymentTotals = useMemo(
    () =>
      salePayments.reduce(
        (acc, payment) => {
          const amount = Number.parseFloat(payment.amount);
          const tip = Number.parseFloat(payment.tipAmount);
          return {
            amount: acc.amount + (Number.isFinite(amount) ? amount : 0),
            tip: acc.tip + (Number.isFinite(tip) ? tip : 0)
          };
        },
        { amount: 0, tip: 0 }
      ),
    [salePayments]
  );
  const paymentDifference = totals.netAmount - paymentTotals.amount;
  const paymentsAreBalanced = Math.abs(paymentDifference) <= 0.01;

  const returnLines = useMemo(() => {
    if (!returnSale) {
      return [];
    }
    const usage = new Map<string, number>();
    if (returnSale.returns) {
      for (const existingReturn of returnSale.returns) {
        existingReturn.items.forEach((item) => {
          usage.set(item.saleItemId, (usage.get(item.saleItemId) ?? 0) + item.quantity);
        });
      }
    }
    return returnSale.items.map((item) => {
      const alreadyReturned = usage.get(item.id) ?? 0;
      const available = Math.max(item.quantity - alreadyReturned, 0);
      const requested = Math.min(Math.max(returnSelections[item.id] ?? 0, 0), available);
      return {
        ...item,
        alreadyReturned,
        available,
        selected: requested
      };
    });
  }, [returnSale, returnSelections]);

  const selectedReturnLines = useMemo(
    () => returnLines.filter((line) => line.selected > 0),
    [returnLines]
  );

  const returnEstimates = useMemo(() => {
    if (!returnSale || selectedReturnLines.length === 0) {
      return { net: 0, tax: 0, total: 0 };
    }
    const saleNetBase = returnSale.items.reduce((sum, item) => sum + item.lineTotal, 0);
    const taxFactor =
      saleNetBase > 0 && returnSale.taxAmount ? returnSale.taxAmount / saleNetBase : 0;
    let net = 0;
    let tax = 0;
    for (const line of selectedReturnLines) {
      const unitNet = line.quantity > 0 ? line.lineTotal / line.quantity : 0;
      const lineNet = unitNet * line.selected;
      const lineTax = lineNet * taxFactor;
      net += lineNet;
      tax += lineTax;
    }
    return {
      net,
      tax,
      total: net + tax
    };
  }, [returnSale, selectedReturnLines]);

  const returnSessionOpen = useMemo(
    () => (returnSale ? sessions.some((session) => session.id === returnSale.session.id) : false),
    [returnSale, sessions]
  );

  const handleAddPaymentRow = useCallback(() => {
    setSalePayments((current) => [...current, createPaymentDraft()]);
  }, []);

  const handleRemovePaymentRow = useCallback((id: string) => {
    setSalePayments((current) => (current.length <= 1 ? current : current.filter((payment) => payment.id !== id)));
  }, []);

  const handlePaymentChange = useCallback((id: string, patch: Partial<SalePaymentDraft>) => {
    setSalePayments((current) =>
      current.map((payment) => (payment.id === id ? { ...payment, ...patch } : payment))
    );
  }, []);

  const handleReturnQuantityChange = useCallback((saleItemId: string, value: number, max: number) => {
    setReturnSelections((current) => {
      const safeValue = Math.min(Math.max(Math.trunc(value), 0), max);
      if (!safeValue) {
        const { [saleItemId]: _omit, ...rest } = current;
        return rest;
      }
      return { ...current, [saleItemId]: safeValue };
    });
  }, []);

  const handleSelectAllReturnLines = useCallback(() => {
    setReturnSelections((current) => {
      if (!returnSale) {
        return current;
      }
      const nextEntries = returnLines
        .filter((line) => line.available > 0)
        .map((line) => [line.id, line.available] as const);
      return Object.fromEntries(nextEntries);
    });
  }, [returnLines, returnSale]);

  const handleClearReturnForm = useCallback(() => {
    setReturnSale(null);
    setReturnSearchValue('');
    setReturnSelections({});
    setReturnRefundMethod('CASH');
    setReturnNote('');
    setReturnReference('');
    setReturnOverrideAmount('');
    setReturnFormError(null);
    setReturnSuccessMessage(null);
  }, []);


  useEffect(() => {
    setSalePayments((current) => {
      if (current.length !== 1) {
        return current;
      }
      const [payment] = current;
      const numericAmount = Number.parseFloat(payment.amount);
      if (!Number.isFinite(numericAmount) || Math.abs(numericAmount - totals.netAmount) > 0.01) {
        return [
          {
            ...payment,
            amount: totals.netAmount > 0 ? totals.netAmount.toFixed(2) : ''
          }
        ];
      }
      return current;
    });
  }, [totals.netAmount]);

  const dailyReport = useMemo(() => {
    if (historySessions.length === 0) {
      return {
        sessionsConsidered: 0,
        closedCount: 0,
        forcedCount: 0,
        openCount: 0,
        netSales: 0,
        taxTotal: 0,
        refundTotal: 0,
      expectedCash: 0,
      countedCash: 0,
      difference: 0,
      manualCashIn: 0,
      manualCashOut: 0,
      averageTolerance: 0,
      paymentsBreakdown: {} as Record<string, number>,
      tipsBreakdown: {} as Record<string, number>,
      totalTips: 0
    };
  }

  let sessionsConsidered = 0;
  let closedCount = 0;
    let forcedCount = 0;
    let openCount = 0;
    let netSales = 0;
    let taxTotal = 0;
    let refundTotal = 0;
    let expectedCash = 0;
  let countedCash = 0;
  let difference = 0;
  let manualCashIn = 0;
  let manualCashOut = 0;
  let toleranceAccumulator = 0;
  let totalTips = 0;
  const payments = new Map<string, number>();
  const tips = new Map<string, number>();

  for (const session of historySessions) {
    if (session.status === 'OPEN') {
      openCount += 1;
      continue;
      }

      if (session.status === 'CLOSED') {
        closedCount += 1;
      } else if (session.status === 'FORCE_CLOSED') {
        forcedCount += 1;
      }

      sessionsConsidered += 1;

      netSales += session.netSales ?? 0;
      taxTotal += session.taxTotal ?? 0;
      refundTotal += session.refundTotal ?? 0;
      expectedCash += session.expectedCash ?? 0;
      countedCash += session.closingFloat ?? 0;
      difference += session.cashDiff ?? 0;
      manualCashIn += session.manualCashIn ?? 0;
      manualCashOut += session.manualCashOut ?? 0;
      toleranceAccumulator += session.cashTolerance ?? 0;
      totalTips += session.totalTips ?? 0;

      if (session.paymentsBreakdown) {
        for (const [method, amount] of Object.entries(session.paymentsBreakdown)) {
          payments.set(method, (payments.get(method) ?? 0) + amount);
        }
      }

      if (session.tipsBreakdown) {
        for (const [method, amount] of Object.entries(session.tipsBreakdown)) {
          tips.set(method, (tips.get(method) ?? 0) + amount);
        }
      }
    }

    return {
      sessionsConsidered,
      closedCount,
      forcedCount,
      openCount,
      netSales,
      taxTotal,
      refundTotal,
      expectedCash,
      countedCash,
      difference,
      manualCashIn,
      manualCashOut,
      averageTolerance: sessionsConsidered ? toleranceAccumulator / sessionsConsidered : 0,
      paymentsBreakdown: Object.fromEntries(payments),
      tipsBreakdown: Object.fromEntries(tips),
      totalTips
    };
  }, [historySessions]);

  const createCashMovementDraft = useCallback(
    (type: 'IN' | 'OUT' = 'IN'): CashMovementDraft => ({
      id: generateId(),
      type,
      amount: '',
      note: ''
    }),
    []
  );

  const mapMovementsToDrafts = useCallback(
    (movements: CashMovement[] | null | undefined): CashMovementDraft[] => {
      if (!movements?.length) {
        return [];
      }
      return movements.map((movement) => ({
        id: generateId(),
        type: movement.type,
        amount: movement.amount ? movement.amount.toFixed(2) : '',
        note: movement.note ?? ''
      }));
    },
    []
  );

  const handleAddCashMovement = useCallback(
    (type: 'IN' | 'OUT') => {
      setCashMovements((current) => [...current, createCashMovementDraft(type)]);
    },
    [createCashMovementDraft]
  );

  const handleUpdateCashMovement = useCallback(
    (index: number, patch: Partial<CashMovementDraft>) => {
      setCashMovements((current) =>
        current.map((movement, movementIndex) =>
          movementIndex === index ? { ...movement, ...patch } : movement
        )
      );
    },
    []
  );

  const handleRemoveCashMovement = useCallback((index: number) => {
    setCashMovements((current) => current.filter((_, movementIndex) => movementIndex !== index));
  }, []);

  const hasPermission = useCallback(
    (permission: string) => user?.permissions?.includes(permission) ?? false,
    [user]
  );

  const canViewTerminals = hasPermission('pos.terminals.read');
  const canManageTerminals = hasPermission('pos.terminals.manage');
  const canViewSessions = hasPermission('pos.sessions.read');
  const canOpenSession = hasPermission('pos.sessions.open');
  const canCloseSession = hasPermission('pos.sessions.close');
  const canOverrideSession = hasPermission('pos.sessions.override');
  const canViewSales = hasPermission('pos.sales.read');
  const canCreateSales = hasPermission('pos.sales.create');
  const canViewSaleDetails = hasPermission('pos.sales.retrieve');
  const canProcessReturns = hasPermission('pos.sales.create');

  useEffect(() => {
    if (!sessionToClose) {
      sessionToCloseIdRef.current = null;
      setCashMovements([]);
      setCloseMode('standard');
      setForceCloseReason('');
      return;
    }
    if (sessionToCloseIdRef.current === sessionToClose.id) {
      return;
    }
    sessionToCloseIdRef.current = sessionToClose.id;
    setForceCloseReason('');
    setClosingFloat('');
    setClosingCashIn(
      sessionToClose.manualCashIn !== null && sessionToClose.manualCashIn !== undefined
        ? String(sessionToClose.manualCashIn)
        : '0'
    );
    setClosingCashOut(
      sessionToClose.manualCashOut !== null && sessionToClose.manualCashOut !== undefined
        ? String(sessionToClose.manualCashOut)
        : '0'
    );
    setClosingTolerance(String(sessionToClose.cashTolerance ?? DEFAULT_CASH_TOLERANCE));
    setClosingNote(sessionToClose.closingNote ?? '');
    setCashMovements(mapMovementsToDrafts(sessionToClose.closingCashMovements));
    setClosingSummary(null);
  }, [mapMovementsToDrafts, sessionToClose]);

  useEffect(() => {
    historyFiltersRef.current = historyFilters;
  }, [historyFilters]);

  useEffect(() => {
    if (returnSale) {
      setReturnSessionId(returnSale.session.id);
      setReturnSelections({});
      setReturnSuccessMessage(null);
      setReturnFormError(null);
    } else {
      setReturnSessionId('');
      setReturnSelections({});
    }
  }, [returnSale]);

  const resetSaleForm = useCallback(() => {
    setSaleSessionId('');
    setSaleCustomerId('');
    setSaleItems([{ ...emptySaleItem }]);
    setSaleTaxRatePct(12);
    setSalePayments([createPaymentDraft()]);
    setSaleManualReceipt('');
    setSaleCreateOrder(false);
    setFormError(null);
  }, []);

  const handleLogout = useCallback(() => {
    setToken(null);
    setUser(null);
    localStorage.removeItem(STORAGE_KEY);
    setTerminals([]);
    setSessions([]);
    setProducts([]);
    setCustomers([]);
    setRecentSales([]);
    setSelectedTerminal('');
    setOpeningFloat('0');
    setOpeningNote('');
    resetSaleForm();
    setSessionToClose(null);
    setClosingFloat('');
    setClosingCashIn('0');
    setClosingCashOut('0');
    setClosingTolerance(String(DEFAULT_CASH_TOLERANCE));
    setClosingNote('');
    setCashMovements([]);
    setClosingSummary(null);
    setLoginEmail(DEFAULT_EMAIL);
    setLoginPassword(DEFAULT_PASSWORD);
  }, [resetSaleForm]);

  const loadReferenceData = useCallback(
    async (activeToken: string) => {
      setIsLoading(true);
      setError(null);
      setFormError(null);
      try {
        const terminalPromise =
          canViewTerminals || canOpenSession || canManageTerminals
            ? fetchTerminals(activeToken)
            : Promise.resolve<PosTerminal[]>([]);
        const sessionPromise = canViewSessions ? fetchOpenSessions(activeToken) : Promise.resolve<PosSession[]>([]);
        const productPromise = canCreateSales ? fetchProducts(activeToken) : Promise.resolve<ProductSummary[]>([]);
        const customerPromise = fetchCustomers(activeToken);
        const salesPromise = canViewSales ? fetchRecentSales(activeToken) : Promise.resolve<PosSale[]>([]);
        const [terminalData, sessionData, productData, customerData, salesData] = await Promise.all([
          terminalPromise,
          sessionPromise,
          productPromise,
          customerPromise,
          salesPromise
        ]);

        setTerminals(terminalData);
        setSessions(sessionData);
        setProducts(productData);
        setCustomers(customerData);
        setRecentSales(salesData);

        if (sessionData.length > 0) {
          setSaleSessionId((prev) => (prev && sessionData.some((session) => session.id === prev) ? prev : sessionData[0].id));
          setSelectedTerminal((prev) =>
            prev && sessionData.some((session) => session.terminalId === prev) ? prev : sessionData[0].terminalId
          );
          if (canCloseSession) {
            setSessionToClose((current) => {
              if (current) {
                const next = sessionData.find((session) => session.id === current.id);
                return next ?? sessionData[0];
              }
              return sessionData[0];
            });
          }
        } else {
          setSaleSessionId('');
          setSelectedTerminal('');
          setSessionToClose(null);
        }
      } catch (err) {
        setError((err as Error).message || 'Error cargando datos');
      } finally {
        setIsLoading(false);
      }
    },
    [canCloseSession, canCreateSales, canManageTerminals, canOpenSession, canViewSales, canViewSessions, canViewTerminals]
  );

  const handleSearchReturnSale = useCallback(
    async (event?: FormEvent<HTMLFormElement>) => {
      event?.preventDefault();
      if (!token) {
        setReturnFormError('Debes iniciar sesion para buscar tickets.');
        return;
      }
      const query = returnSearchValue.trim();
      if (!query) {
        setReturnFormError('Ingresa un recibo o ID para buscar.');
        return;
      }
      setIsSearchingReturn(true);
      setReturnFormError(null);
      setReturnSuccessMessage(null);
      try {
        let sale: PosSale | null = null;
        if (looksLikeUuid(query)) {
          sale = await fetchSaleById(token, query);
        } else {
          sale = await fetchSaleByReceiptNumber(token, query);
        }
        if (!sale) {
          setReturnSale(null);
          setReturnFormError('No se encontro un ticket con ese identificador.');
          return;
        }
        setReturnSale(sale);
      } catch (err) {
        setReturnSale(null);
        setReturnFormError((err as Error).message || 'No fue posible buscar el ticket.');
      } finally {
        setIsSearchingReturn(false);
      }
    },
    [returnSearchValue, token]
  );

  const handleSubmitReturn = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!token || !returnSale) {
        return;
      }
      if (!returnSessionOpen) {
        setReturnFormError('El turno de la venta no esta abierto.');
        return;
      }
      if (selectedReturnLines.length === 0) {
        setReturnFormError('Selecciona al menos un producto para devolver.');
        return;
      }

      const overrideValue = Number.parseFloat(returnOverrideAmount || '0');
      if (returnOverrideAmount && (!Number.isFinite(overrideValue) || overrideValue <= 0)) {
        setReturnFormError('El monto manual debe ser mayor que cero.');
        return;
      }

      const payload: CreateReturnPayload = {
        sessionId: returnSessionId,
        saleId: returnSale.id,
        refundMethod: returnRefundMethod,
        note: returnNote.trim() || undefined,
        reference: returnReference.trim() || undefined,
        items: selectedReturnLines.map((line) => ({
          saleItemId: line.id,
          quantity: line.selected
        }))
      };

      if (returnOverrideAmount && Number.isFinite(overrideValue) && overrideValue > 0) {
        payload.refundAmount = overrideValue;
      }

      try {
        setIsSubmittingReturn(true);
        await createReturn(token, payload);
        setReturnSuccessMessage('Devolucion registrada correctamente.');
        setReturnSelections({});
        setReturnOverrideAmount('');
        const refreshedSale = await fetchSaleById(token, returnSale.id);
        setReturnSale(refreshedSale);
        await loadReferenceData(token);
      } catch (err) {
        setReturnFormError((err as Error).message || 'No fue posible registrar la devolucion.');
      } finally {
        setIsSubmittingReturn(false);
      }
    },
    [
      loadReferenceData,
      returnNote,
      returnOverrideAmount,
      returnRefundMethod,
      returnReference,
      returnSale,
      returnSessionId,
      returnSessionOpen,
      selectedReturnLines,
      token
    ]
  );

  const handleLogin = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      try {
        setIsLoading(true);
        setError(null);
        const response = await login({ email: loginEmail, password: loginPassword });
        localStorage.setItem(STORAGE_KEY, response.token);
        setToken(response.token);
        setUser(response.user);
        await loadReferenceData(response.token);
      } catch (err) {
        setError((err as Error).message || 'Credenciales invalidas');
      } finally {
        setIsLoading(false);
      }
    },
    [loadReferenceData, loginEmail, loginPassword]
  );

  const handleOpenSession = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!token || !selectedTerminal) return;
      try {
        setIsLoading(true);
        await createTerminalSession(token, {
          terminalId: selectedTerminal,
          openingFloat: Number(openingFloat) || undefined,
          note: openingNote.trim() || undefined
        });
        await loadReferenceData(token);
        setOpeningFloat('0');
        setOpeningNote('');
      } catch (err) {
        setError((err as Error).message || 'No fue posible abrir el turno');
      } finally {
        setIsLoading(false);
      }
    },
    [loadReferenceData, openingFloat, openingNote, selectedTerminal, token]
  );

  const handleCloseSessionClick = useCallback(
    (session: PosSession) => {
      if (!canCloseSession) {
        setError('No cuentas con permisos para cerrar turnos.');
        return;
      }
      setCloseMode('standard');
      setForceCloseReason('');
      setSessionToClose(session);
      setActivePage('close-session');
    },
    [canCloseSession]
  );

  const handleForceCloseSessionClick = useCallback(
    (session: PosSession) => {
      if (!canOverrideSession) {
        setError('No cuentas con permisos para forzar cierres.');
        return;
      }
      setCloseMode('force');
      setForceCloseReason('');
      setSessionToClose(session);
      setActivePage('close-session');
    },
    [canOverrideSession]
  );

  const runHistoryQuery = useCallback(
    async (filters: typeof historyFilters, silent = false) => {
      if (!token || !canViewSessions) {
        return;
      }

      const params: ListSessionsParams = {};
      if (filters.terminalId) {
        params.terminalId = filters.terminalId;
      }
      if (filters.status) {
        params.status = filters.status as ListSessionsParams['status'];
      }
      if (filters.userId) {
        params.userId = filters.userId;
      }
      if (filters.from) {
        params.from = new Date(`${filters.from}T00:00:00`).toISOString();
      }
      if (filters.to) {
        params.to = new Date(`${filters.to}T23:59:59`).toISOString();
      }

      if (!silent) {
        setIsLoadingHistory(true);
        setHistoryError(null);
      }

      try {
        const history = await fetchSessions(token, params);
        setHistorySessions(history);
      } catch (err) {
        if (!silent) {
          setHistoryError((err as Error).message || 'No fue posible cargar el historial de turnos');
        }
      } finally {
        if (!silent) {
          setIsLoadingHistory(false);
        }
      }
    },
    [canViewSessions, token]
  );

  const handleSubmitCloseSession = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!token || !sessionToClose) return;
      if (!canCloseSession) {
        setError('No cuentas con permisos para cerrar turnos.');
        return;
      }

      const countedCash = Number.parseFloat(closingFloat);
      if (!Number.isFinite(countedCash) || countedCash < 0) {
        setError('Ingresa un conteo de efectivo valido.');
        return;
      }

      const cashInValue = Number.parseFloat(closingCashIn || '0');
      const cashOutValue = Number.parseFloat(closingCashOut || '0');
      const toleranceValue = Number.parseFloat(closingTolerance || '0');

      const payload: CloseSessionPayload = {
        closingFloat: countedCash,
        cashInAdjustments: Number.isFinite(cashInValue) && cashInValue > 0 ? cashInValue : undefined,
        cashOutAdjustments: Number.isFinite(cashOutValue) && cashOutValue > 0 ? cashOutValue : undefined,
        tolerance: Number.isFinite(toleranceValue) && toleranceValue >= 0 ? toleranceValue : undefined,
        note: closingNote.trim() || undefined
      };

      const movementPayloads = cashMovements
        .map((movement) => {
          const movementAmount = Number.parseFloat(movement.amount || '0');
          if (!Number.isFinite(movementAmount) || movementAmount <= 0) {
            return null;
          }
          const trimmedNote = movement.note.trim();
          const payload: {
            type: 'IN' | 'OUT';
            amount: number;
            note?: string;
          } = {
            type: movement.type,
            amount: movementAmount
          };
          if (trimmedNote) {
            payload.note = trimmedNote;
          }
          return payload;
        })
        .filter(
          (
            movement
          ): movement is {
            type: 'IN' | 'OUT';
            amount: number;
            note?: string;
          } => movement !== null
        );

      if (movementPayloads.length > 0) {
        payload.cashMovements = movementPayloads;
      }

      if (closeMode === 'force') {
        if (!canOverrideSession) {
          setError('No cuentas con permisos para forzar cierres.');
          return;
        }
        if (!forceCloseReason.trim()) {
          setError('Debes indicar un motivo para el cierre forzado.');
          return;
        }
      }

      try {
        setIsLoading(true);
        const closed =
          closeMode === 'force'
            ? await forceCloseTerminalSession(token, sessionToClose.id, {
                ...payload,
                reason: forceCloseReason.trim()
              })
            : await closeTerminalSession(token, sessionToClose.id, payload);
        const expectedCash = closed.expectedCash ?? 0;
        const difference = closed.cashDiff ?? countedCash - expectedCash;
        const toleranceApplied = closed.cashTolerance ?? (payload.tolerance ?? DEFAULT_CASH_TOLERANCE);
        setClosingSummary({
          terminalCode: closed.terminal.code,
          expectedCash,
          countedCash,
          difference,
          manualCashIn: closed.manualCashIn ?? 0,
          manualCashOut: closed.manualCashOut ?? 0,
          tolerance: toleranceApplied,
          withinTolerance: Math.abs(difference) <= toleranceApplied,
          netSales: closed.netSales ?? 0,
          taxTotal: closed.taxTotal ?? 0,
          refundTotal: closed.refundTotal ?? 0,
          status: closed.status,
          forceReason: closed.forceClosedReason ?? null,
          paymentsBreakdown: closed.paymentsBreakdown ?? null,
          tipsBreakdown: closed.tipsBreakdown ?? null,
          refundsBreakdown: closed.refundsBreakdown ?? null,
          totalTips: closed.totalTips ?? 0,
          movements: closed.closingCashMovements ?? null,
          closedAt: closed.closedAt ?? new Date().toISOString()
        });
        setCloseMode('standard');
        setForceCloseReason('');
        setSessionToClose(null);
        setClosingFloat('');
        setClosingCashIn('0');
        setClosingCashOut('0');
        setClosingTolerance(String(DEFAULT_CASH_TOLERANCE));
        setClosingNote('');
        setCashMovements([]);
        await loadReferenceData(token);
        await runHistoryQuery(historyFiltersRef.current, true);
      } catch (err) {
        setError((err as Error).message || 'No fue posible cerrar el turno');
      } finally {
          setIsLoading(false);
      }
    },
    [
      canCloseSession,
      canOverrideSession,
      closeMode,
      closingCashIn,
      closingCashOut,
      closingFloat,
      closingNote,
      closingTolerance,
      cashMovements,
      forceCloseReason,
      loadReferenceData,
      runHistoryQuery,
      sessionToClose,
      token
    ]
  );

  const handleReopenSession = useCallback(
    async (session: PosSession) => {
      if (!token) return;
      if (!canOverrideSession) {
        setError('No cuentas con permisos para reabrir turnos.');
        return;
      }
      const noteInput = window.prompt('Motivo (opcional) para la reapertura del turno') ?? '';
      const notePayload = noteInput.trim() ? { note: noteInput.trim() } : undefined;
      try {
        setIsLoading(true);
        await reopenTerminalSession(token, session.id, notePayload);
        await loadReferenceData(token);
        await runHistoryQuery(historyFiltersRef.current, true);
      } catch (err) {
        setError((err as Error).message || 'No fue posible reabrir el turno');
      } finally {
        setIsLoading(false);
      }
    },
    [canOverrideSession, loadReferenceData, runHistoryQuery, token]
  );

  const handleHistorySearch = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      await runHistoryQuery(historyFilters);
    },
    [historyFilters, runHistoryQuery]
  );

  const handleClearHistoryFilters = useCallback(() => {
    setHistoryFilters({
      terminalId: '',
      status: '',
      userId: '',
      from: '',
      to: ''
    });
    setHistorySessions([]);
    setHistoryError(null);
  }, []);

  const handleDownloadSummary = useCallback(() => {
    if (!closingSummary) return;

    const formattedDate = new Date(closingSummary.closedAt).toISOString().replace(/[:T]/g, '-').slice(0, 19);
    const doc = `<!DOCTYPE html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <title>Resumen de cierre ${closingSummary.terminalCode}</title>
    <style>
      body { font-family: Arial, sans-serif; margin: 24px; color: #0f172a; }
      h1 { font-size: 20px; margin-bottom: 0.5rem; }
      h2 { font-size: 16px; margin-top: 1.5rem; }
      table { border-collapse: collapse; width: 100%; margin-top: 0.75rem; }
      th, td { border: 1px solid #cbd5f5; padding: 8px; text-align: left; font-size: 14px; }
      th { background-color: #e2e8f0; }
      .muted { color: #64748b; font-size: 13px; }
    </style>
  </head>
  <body>
    <h1>Resumen de cierre ${closingSummary.terminalCode}</h1>
    <p class="muted">Generado el ${new Date().toLocaleString()}</p>

    <h2>Arqueo de efectivo</h2>
    <table>
      <tbody>
        <tr><th>Esperado</th><td>${formatCurrency(closingSummary.expectedCash)}</td></tr>
        <tr><th>Contado</th><td>${formatCurrency(closingSummary.countedCash)}</td></tr>
        <tr><th>Diferencia</th><td>${formatCurrency(closingSummary.difference)}</td></tr>
        <tr><th>Ingresos manuales</th><td>${formatCurrency(closingSummary.manualCashIn)}</td></tr>
        <tr><th>Egresos manuales</th><td>${formatCurrency(closingSummary.manualCashOut)}</td></tr>
        <tr><th>Tolerancia</th><td>${formatCurrency(closingSummary.tolerance)}</td></tr>
      </tbody>
    </table>

    <h2>Ventas del turno</h2>
    <table>
      <tbody>
        <tr><th>Ventas netas</th><td>${formatCurrency(closingSummary.netSales)}</td></tr>
        <tr><th>Impuestos</th><td>${formatCurrency(closingSummary.taxTotal)}</td></tr>
        <tr><th>Devoluciones</th><td>${formatCurrency(closingSummary.refundTotal)}</td></tr>
      </tbody>
    </table>

    ${
      closingSummary.paymentsBreakdown
        ? `<h2>Pagos por metodo</h2>
    <table>
      <thead>
        <tr><th>Metodo</th><th>Monto</th></tr>
      </thead>
      <tbody>
        ${Object.entries(closingSummary.paymentsBreakdown)
          .map(([method, amount]) => `<tr><td>${method}</td><td>${formatCurrency(amount)}</td></tr>`)
          .join('')}
      </tbody>
    </table>`
        : ''
    }

    ${
      closingSummary.refundsBreakdown && Object.keys(closingSummary.refundsBreakdown).length > 0
        ? `<h2>Reembolsos por metodo</h2>
    <table>
      <thead>
        <tr><th>Metodo</th><th>Monto</th></tr>
      </thead>
      <tbody>
        ${Object.entries(closingSummary.refundsBreakdown)
          .map(([method, amount]) => `<tr><td>${method}</td><td>${formatCurrency(amount)}</td></tr>`)
          .join('')}
      </tbody>
    </table>`
        : ''
    }

    ${
      closingSummary.totalTips > 0 ||
      (closingSummary.tipsBreakdown && Object.keys(closingSummary.tipsBreakdown).length > 0)
        ? `<h2>Propinas</h2>
    <table>
      <thead>
        <tr><th>Descripcion</th><th>Monto</th></tr>
      </thead>
      <tbody>
        <tr><td>Total propinas</td><td>${formatCurrency(closingSummary.totalTips)}</td></tr>
        ${
          closingSummary.tipsBreakdown
            ? Object.entries(closingSummary.tipsBreakdown)
                .map(([method, amount]) => `<tr><td>${method}</td><td>${formatCurrency(amount)}</td></tr>`)
                .join('')
            : ''
        }
      </tbody>
    </table>`
        : ''
    }

    ${
      closingSummary.movements && closingSummary.movements.length > 0
        ? `<h2>Movimientos de caja</h2>
    <table>
      <thead>
        <tr><th>Tipo</th><th>Monto</th><th>Nota</th></tr>
      </thead>
      <tbody>
        ${closingSummary.movements
          .map(
            (movement) =>
              `<tr><td>${movement.type === 'IN' ? 'Ingreso' : 'Egreso'}</td><td>${formatCurrency(
                movement.amount
              )}</td><td>${movement.note ?? 'Sin nota'}</td></tr>`
          )
          .join('')}
      </tbody>
    </table>`
        : ''
    }
  </body>
</html>`;

    const blob = new Blob([doc], { type: 'text/html' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `resumen-cierre-${closingSummary.terminalCode}-${formattedDate}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [closingSummary]);

  const handleDownloadCsv = useCallback(() => {
    if (!closingSummary) return;

    const formattedDate = new Date(closingSummary.closedAt).toISOString().replace(/[:T]/g, '-').slice(0, 19);

    const rows: string[][] = [
      ['Campo', 'Valor'],
      ['Terminal', closingSummary.terminalCode],
      ['Estado', closingSummary.status],
      ['Cerrado el', new Date(closingSummary.closedAt).toLocaleString()],
      ['Esperado', formatCurrency(closingSummary.expectedCash)],
      ['Contado', formatCurrency(closingSummary.countedCash)],
      ['Diferencia', formatCurrency(closingSummary.difference)],
      ['Ingresos manuales', formatCurrency(closingSummary.manualCashIn)],
      ['Egresos manuales', formatCurrency(closingSummary.manualCashOut)],
      ['Tolerancia promedio', formatCurrency(closingSummary.tolerance)],
      ['Dentro de tolerancia', closingSummary.withinTolerance ? 'Si' : 'No'],
      ['Ventas netas', formatCurrency(closingSummary.netSales)],
      ['Impuestos', formatCurrency(closingSummary.taxTotal)],
      ['Devoluciones', formatCurrency(closingSummary.refundTotal)],
      ['Propinas totales', formatCurrency(closingSummary.totalTips)]
    ];

    if (closingSummary.forceReason) {
      rows.push(['Motivo cierre forzado', closingSummary.forceReason]);
    }

    if (closingSummary.paymentsBreakdown) {
      rows.push([], ['Metodo de pago', 'Monto']);
      for (const [method, amount] of Object.entries(closingSummary.paymentsBreakdown)) {
        rows.push([method, formatCurrency(amount)]);
      }
    }
    if (closingSummary.refundsBreakdown && Object.keys(closingSummary.refundsBreakdown).length > 0) {
      rows.push([], ['Metodo de reembolso', 'Monto']);
      for (const [method, amount] of Object.entries(closingSummary.refundsBreakdown)) {
        rows.push([method, formatCurrency(amount)]);
      }
    }

    if (closingSummary.tipsBreakdown && Object.keys(closingSummary.tipsBreakdown).length > 0) {
      rows.push([], ['Metodo propina', 'Monto']);
      for (const [method, amount] of Object.entries(closingSummary.tipsBreakdown)) {
        rows.push([method, formatCurrency(amount)]);
      }
    }

    if (closingSummary.movements && closingSummary.movements.length > 0) {
      rows.push([], ['Movimiento', 'Monto'], ...closingSummary.movements.map((movement) => [
        movement.type === 'IN' ? `Ingreso${movement.note ? ` (${movement.note})` : ''}` : `Egreso${movement.note ? ` (${movement.note})` : ''}`,
        formatCurrency(movement.amount)
      ]));
    }

    const csvContent =
      '\ufeff' +
      rows
        .map((row) =>
          row
            .map((cell) => {
              const stringCell = String(cell ?? '');
              return `"${stringCell.replace(/"/g, '""')}"`;
            })
            .join(',')
        )
        .join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `resumen-cierre-${closingSummary.terminalCode}-${formattedDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }, [closingSummary]);

  const handleDownloadPdf = useCallback(() => {
    if (!closingSummary) return;

    const doc = new jsPDF();
    const marginLeft = 14;
    const formattedClosedAt = new Date(closingSummary.closedAt).toLocaleString();
    const formattedDate = new Date(closingSummary.closedAt).toISOString().replace(/[:T]/g, '-').slice(0, 19);

    doc.setFontSize(14);
    doc.text(`Resumen de cierre - ${closingSummary.terminalCode}`, marginLeft, 20);
    doc.setFontSize(10);
    doc.text(`Cerrado el ${formattedClosedAt}`, marginLeft, 26);

    autoTable(doc, {
      startY: 32,
      head: [['Campo', 'Valor']],
      body: [
        ['Estado', closingSummary.status],
        ['Esperado', formatCurrency(closingSummary.expectedCash)],
        ['Contado', formatCurrency(closingSummary.countedCash)],
        ['Diferencia', formatCurrency(closingSummary.difference)],
        ['Ingresos manuales', formatCurrency(closingSummary.manualCashIn)],
        ['Egresos manuales', formatCurrency(closingSummary.manualCashOut)],
        ['Tolerancia', formatCurrency(closingSummary.tolerance)],
        ['Dentro de tolerancia', closingSummary.withinTolerance ? 'Si' : 'No'],
        ['Ventas netas', formatCurrency(closingSummary.netSales)],
        ['Impuestos', formatCurrency(closingSummary.taxTotal)],
        ['Devoluciones', formatCurrency(closingSummary.refundTotal)],
        ['Propinas totales', formatCurrency(closingSummary.totalTips)],
        ...(closingSummary.forceReason ? [['Motivo cierre forzado', closingSummary.forceReason]] : [])
      ],
      styles: { fontSize: 10 }
    });

    let nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 32;

    if (closingSummary.paymentsBreakdown) {
      autoTable(doc, {
        startY: nextY + 6,
        head: [['Metodo de pago', 'Monto']],
        body: Object.entries(closingSummary.paymentsBreakdown).map(([method, amount]) => [
          method,
          formatCurrency(amount)
        ]),
        styles: { fontSize: 10 }
      });
      nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY;
    }

    if (closingSummary.refundsBreakdown && Object.keys(closingSummary.refundsBreakdown).length > 0) {
      autoTable(doc, {
        startY: nextY + 6,
        head: [['Metodo de reembolso', 'Monto']],
        body: Object.entries(closingSummary.refundsBreakdown).map(([method, amount]) => [
          method,
          formatCurrency(amount)
        ]),
        styles: { fontSize: 10 }
      });
      nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY;
    }

    if (closingSummary.tipsBreakdown && Object.keys(closingSummary.tipsBreakdown).length > 0) {
      autoTable(doc, {
        startY: nextY + 6,
        head: [['Metodo propina', 'Monto']],
        body: Object.entries(closingSummary.tipsBreakdown).map(([method, amount]) => [
          method,
          formatCurrency(amount)
        ]),
        styles: { fontSize: 10 }
      });
      nextY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? nextY;
    }

    if (closingSummary.movements && closingSummary.movements.length > 0) {
      autoTable(doc, {
        startY: nextY + 6,
        head: [['Tipo', 'Monto', 'Nota']],
        body: closingSummary.movements.map((movement) => [
          movement.type === 'IN' ? 'Ingreso' : 'Egreso',
          formatCurrency(movement.amount),
          movement.note ?? 'Sin nota'
        ]),
        styles: { fontSize: 10 }
      });
    }

    doc.save(`resumen-cierre-${closingSummary.terminalCode}-${formattedDate}.pdf`);
  }, [closingSummary]);

  const handleCreateTerminal = useCallback(async () => {
    if (!token) return;
    if (!canManageTerminals) {
      setError('No cuentas con permisos para administrar terminales.');
      return;
    }
    const code = prompt('Codigo del nuevo terminal');
    if (!code) return;
    try {
      setIsLoading(true);
      await createTerminal(token, { code });
      await loadReferenceData(token);
    } catch (err) {
      setError((err as Error).message || 'No fue posible registrar el terminal.');
    } finally {
      setIsLoading(false);
    }
  }, [canManageTerminals, loadReferenceData, token]);

  const handleFetchSaleDetails = useCallback(
    async (saleId: string) => {
      if (!token || !canViewSaleDetails) return;
      setSaleDetailsLoadingId(saleId);
      setSaleDetailsError(null);
      try {
        const sale = await fetchSaleById(token, saleId, { includeClosed: userCanOverride });
        setSaleDetailsCache((current) => ({ ...current, [saleId]: sale }));
      } catch (err) {
        const status = (err as Error & { status?: number }).status;
        if (!userCanOverride && status === 409) {
          saleDetailsBlockedRef.current.add(saleId);
          setSaleDetailsError(
            'El turno asociado a esta venta ya fue cerrado. La reimpresion no esta permitida.'
          );
        } else {
          setSaleDetailsError((err as Error).message || 'No fue posible obtener los detalles de la venta');
        }
      } finally {
        setSaleDetailsLoadingId(null);
      }
    },
    [canViewSaleDetails, token, userCanOverride]
  );

  const handleToggleSaleDetails = useCallback(
    async (saleId: string) => {
      if (expandedSaleId === saleId) {
        setExpandedSaleId(null);
        return;
      }
      setExpandedSaleId(saleId);
      setSaleDetailsError(null);
      if (saleDetailsBlockedRef.current.has(saleId)) {
        setSaleDetailsError(
          'El turno asociado a esta venta ya fue cerrado. La reimpresion no esta permitida.'
        );
        return;
      }
      if (!saleDetailsCache[saleId]) {
        await handleFetchSaleDetails(saleId);
      }
    },
    [expandedSaleId, handleFetchSaleDetails, saleDetailsCache]
  );

  const handleAddSaleItem = useCallback(() => {
    setSaleItems((current) => [...current, { ...emptySaleItem }]);
  }, []);

  const handleRemoveSaleItem = useCallback((index: number) => {
    setSaleItems((current) => current.filter((_, idx) => idx !== index));
  }, []);

  const handleSaleItemChange = useCallback(
    (index: number, field: keyof SaleItemDraft, value: string) => {
      setSaleItems((current) =>
        current.map((item, idx) => {
          if (idx !== index) return item;
          if (field === 'productId') {
            const product = products.find((p) => p.id === value);
            return {
              ...item,
              productId: value || undefined,
              unitPrice: product?.unitPrice ?? item.unitPrice
            };
          }
          if (field === 'quantity') {
            const qty = Number.parseInt(value, 10);
            return {
              ...item,
              quantity: Number.isFinite(qty) && qty > 0 ? qty : 1
            };
          }
          if (field === 'unitPrice') {
            const price = Number.parseFloat(value);
            return {
              ...item,
              unitPrice: Number.isFinite(price) && price >= 0 ? price : item.unitPrice
            };
          }
          if (field === 'discountAmount') {
            const discount = Number.parseFloat(value);
            return {
              ...item,
              discountAmount: Number.isFinite(discount) && discount >= 0 ? discount : 0
            };
          }
          return item;
        })
      );
    },
    [products]
  );

  const handleCreateSale = useCallback(
    async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      if (!token || !saleSessionId) {
        setFormError('Selecciona un turno activo.');
        return;
      }
      if (!canCreateSales) {
        setFormError('No cuentas con permisos para registrar ventas.');
        return;
      }
      const validItems = saleItems.filter((item) => item.productId && item.unitPrice !== undefined);
      if (validItems.length === 0) {
        setFormError('Agrega al menos un producto a la venta.');
        return;
      }

      if (saleCreateOrder && !saleCustomerId) {
        setFormError('Selecciona un cliente para registrar la venta en el ERP.');
        return;
      }

      const sanitizedPayments = salePayments
        .map((payment) => {
          const amount = Number.parseFloat(payment.amount);
          const tip = Number.parseFloat(payment.tipAmount);
          const currency = payment.currencyCode.trim();
          const exchangeRateValue = Number.parseFloat(payment.exchangeRate);
          return {
            id: payment.id,
            method: payment.method,
            amount,
            tipAmount: Number.isFinite(tip) && tip > 0 ? tip : 0,
            currencyCode: currency ? currency.toUpperCase() : undefined,
            exchangeRate: Number.isFinite(exchangeRateValue) && exchangeRateValue > 0 ? exchangeRateValue : undefined,
            reference: payment.reference.trim()
          };
        })
        .filter((payment) => Number.isFinite(payment.amount) && payment.amount > 0);

      if (sanitizedPayments.length === 0) {
        setFormError('Agrega al menos un pago con monto mayor a cero.');
        return;
      }

      for (const payment of salePayments) {
        if (payment.tipAmount) {
          const tip = Number.parseFloat(payment.tipAmount);
          if (!Number.isFinite(tip) || tip < 0) {
            setFormError('La propina debe ser un numero mayor o igual a cero.');
            return;
          }
        }
        if (payment.currencyCode.trim() && payment.currencyCode.trim().length < 2) {
          setFormError('El codigo de moneda debe tener al menos 2 caracteres.');
          return;
        }
        if (payment.exchangeRate) {
          const rate = Number.parseFloat(payment.exchangeRate);
          if (!Number.isFinite(rate) || rate <= 0) {
            setFormError('El tipo de cambio debe ser mayor que cero.');
            return;
          }
        }
      }

      const paymentAmountSum = sanitizedPayments.reduce((sum, payment) => sum + (payment.amount ?? 0), 0);
      const tolerance = 0.01;
      if (Math.abs(paymentAmountSum - totals.netAmount) > tolerance) {
        setFormError('La suma de los pagos debe coincidir con el total de la venta.');
        return;
      }

      const paymentsPayload = sanitizedPayments.map((payment) => ({
        method: payment.method,
        amount: Math.round(payment.amount * 100) / 100,
        tipAmount: payment.tipAmount > 0 ? Math.round(payment.tipAmount * 100) / 100 : undefined,
        currencyCode: payment.currencyCode,
        exchangeRate: payment.exchangeRate,
        reference: payment.reference || undefined
      }));

      const payload = {
        sessionId: saleSessionId,
        customerId: saleCustomerId || undefined,
        manualReceiptNumber: saleManualReceipt || undefined,
        taxRatePct: saleTaxRatePct || undefined,
        items: validItems.map((item) => ({
          productId: item.productId!,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          discountAmount: item.discountAmount || undefined
        })),
        payments: paymentsPayload,
        createSalesOrder: saleCreateOrder || undefined
      };

      try {
        setIsLoading(true);
        setFormError(null);
        const sale = await createSale(token, payload);
        setRecentSales((current) => [sale, ...current].slice(0, 20));
        await loadReferenceData(token);
        resetSaleForm();
      } catch (err) {
        setFormError((err as Error).message || 'No fue posible registrar la venta.');
      } finally {
        setIsLoading(false);
      }
    },
    [
      canCreateSales,
      loadReferenceData,
      resetSaleForm,
      saleCustomerId,
      saleCreateOrder,
      saleItems,
      saleManualReceipt,
      salePayments,
      saleSessionId,
      saleTaxRatePct,
      token,
      totals.netAmount
    ]
  );

  useEffect(() => {
    const bootstrap = async () => {
      if (!token) {
        setIsInitializing(false);
        return;
      }
      try {
        const profile = await fetchProfile(token);
        setUser(profile);
        await loadReferenceData(token);
      } catch {
        setToken(null);
        localStorage.removeItem(STORAGE_KEY);
        setError('Sesion expirada, ingresa nuevamente.');
      } finally {
        setIsInitializing(false);
      }
    };
    void bootstrap();
  }, [loadReferenceData, token]);

  if (isInitializing) {
    return (
      <div className="app app--loading">
        <div className="card">
          <h2>Inicializando POS...</h2>
        </div>
      </div>
    );
  }

  if (!token || !user) {
    return (
      <div className="app">
        <div className="auth-logo-wrapper">
          <img src={kmcoreLogo} alt="KmCore" className="auth-logo" />
        </div>
        <main className="card auth-card">
          <h1>Iniciar sesion POS</h1>
          <form onSubmit={handleLogin} className="form-grid">
            <label>
              Correo
              <input type="email" value={loginEmail} onChange={(event) => setLoginEmail(event.target.value)} required />
            </label>
            <label>
              Contrasena
              <input type="password"
                value={loginPassword}
                onChange={(event) => setLoginPassword(event.target.value)}
                required
              />
            </label>
            <button type="submit" disabled={isLoading}>
              {isLoading ? 'Ingresando...' : 'Ingresar'}
            </button>
          </form>
          {error && <p className="error-text">{error}</p>}
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="topbar-brand">
          <img src={kmcoreLogo} alt="KmCore" className="topbar-logo" />
          <div>
            <h1>POS ERP</h1>
            <p className="muted">
              Usuario: {user.name} ({user.role})
            </p>
          </div>
        </div>
        <div className="topbar-actions">
          <button className="ghost-button" onClick={() => token && loadReferenceData(token)} disabled={isLoading}>
            Actualizar
          </button>
          <button onClick={handleLogout}>Cerrar sesion</button>
        </div>
      </header>

      <nav className="menu-bar" aria-label="Navegación principal de módulos">
        {menuSections.map((section) => (
          <button
            key={section.id}
            type="button"
            className={`menubar__item ${activePage === section.id ? 'menubar__item--active' : ''}`}
            onClick={() => setActivePage(section.id)}
            aria-current={activePage === section.id ? 'page' : undefined}
          >
            {section.label}
          </button>
        ))}
      </nav>

      {error && <p className="error-text">{error}</p>}

      {['terminals', 'open-session', 'close-session', 'history'].includes(activePage) && (
      <section className="grid">
        {activePage === 'terminals' && (
        <div className="card" id="terminals">
          <h2>Terminales</h2>
          {!canViewTerminals ? (
            <p className="muted">No cuentas con permisos para ver los terminales.</p>
          ) : terminals.length === 0 ? (
            <p className="muted">Aun no hay terminales registrados.</p>
          ) : (
            <ul className="terminal-list">
              {terminals.map((terminal) => {
                const activeSession = sessions.find((session) => session.terminalId === terminal.id);
                return (
                  <li key={terminal.id} className={activeSession ? 'terminal terminal--active' : 'terminal'}>
                    <div>
                      <strong>{terminal.code}</strong>{' '}
                      {terminal.label && <span className="muted">({terminal.label})</span>}
                      <p className="muted">
                        {terminal.warehouse ? `Almacen: ${terminal.warehouse.name}` : 'Sin almacen asociado'}
                      </p>
                    </div>
                    {activeSession ? (
                      <div className="terminal-session">
                        <div>
                          <span>Turno abierto por {activeSession.user.name}</span>
                          {activeSession.openingNote ? (
                            <p className="muted">Nota de apertura: {activeSession.openingNote}</p>
                          ) : null}
                        </div>
                        <div className="terminal-session__actions">
                          {canCloseSession ? (
                            <button
                              onClick={() => handleCloseSessionClick(activeSession)}
                              disabled={isLoading || !canCloseSession}
                              title={!canCloseSession ? 'Requiere permiso pos.sessions.close' : undefined}
                            >
                              Cerrar turno
                            </button>
                          ) : (
                            <span className="muted">Sin permisos para cerrar turnos</span>
                          )}
                          {canOverrideSession ? (
                            <button
                              type="button"
                              className="ghost-button"
                              onClick={() => handleForceCloseSessionClick(activeSession)}
                              disabled={isLoading}
                              title="Forzar cierre del turno"
                            >
                              Forzar cierre
                            </button>
                          ) : null}
                        </div>
                      </div>
                    ) : (
                      <span className="muted">Sin turno activo</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          {canManageTerminals && (
            <button type="button" className="ghost-button" onClick={handleCreateTerminal} disabled={isLoading}>
              Registrar nuevo terminal
            </button>
          )}
        </div>
        )}

        {activePage === 'open-session' && canOpenSession && (
          <div className="card" id="open-session">
            <h2>Abrir turno</h2>
            <form onSubmit={handleOpenSession} className="form-grid">
              <label>
                Terminal
                <select
                  value={selectedTerminal}
                  onChange={(event) => setSelectedTerminal(event.target.value)}
                  disabled={!canOpenSession || terminals.length === 0}
                  required
                >
                  <option value="">Selecciona un terminal</option>
                  {terminals
                    .filter((terminal) => terminal.status === 'ACTIVE')
                    .map((terminal) => (
                      <option key={terminal.id} value={terminal.id}>
                        {terminal.code} {terminal.label ? `(${terminal.label})` : ''}
                      </option>
                    ))}
                </select>
              </label>
              <label>
                Fondo inicial
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={openingFloat}
                  onChange={(event) => setOpeningFloat(event.target.value)}
                />
              </label>
              <label>
                Observacion
                <textarea
                  rows={2}
                  value={openingNote}
                  onChange={(event) => setOpeningNote(event.target.value)}
                  placeholder="Opcional: fondo inicial manual, etc."
                />
              </label>
              <button type="submit" disabled={isLoading || !selectedTerminal}>
                {isLoading ? 'Abriendo...' : 'Abrir turno'}
              </button>
            </form>
          </div>
        )}

        {activePage === 'close-session' && sessionToClose ? (
          <div className="card" id="close-session">
            <h2>
              {closeMode === 'force' ? 'Forzar cierre de turno' : 'Cerrar turno'} -{' '}
              {terminals.find((terminal) => terminal.id === sessionToClose.terminal.id)?.code ??
                sessionToClose.terminal.code}
            </h2>
            <p className="muted">
              Abierto por {sessionToClose.user.name} el {new Date(sessionToClose.openedAt).toLocaleString()}
            </p>
            <form onSubmit={handleSubmitCloseSession} className="form-grid">
              <label>
                Conteo de efectivo
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={closingFloat}
                  onChange={(event) => setClosingFloat(event.target.value)}
                  required
                />
              </label>
              <label>
                Ingresos manuales
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={closingCashIn}
                  onChange={(event) => setClosingCashIn(event.target.value)}
                />
              </label>
              <label>
                Egresos manuales
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={closingCashOut}
                  onChange={(event) => setClosingCashOut(event.target.value)}
                />
              </label>
              <label>
                Tolerancia permitida
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={closingTolerance}
                  onChange={(event) => setClosingTolerance(event.target.value)}
                />
              </label>
              <label>
                Observacion de cierre
                <textarea
                  rows={2}
                  value={closingNote}
                  onChange={(event) => setClosingNote(event.target.value)}
                  placeholder="Opcional: arqueo, diferencias, etc."
                />
              </label>
              {closeMode === 'force' ? (
                <label>
                  Motivo de cierre forzado
                  <textarea
                    rows={3}
                    value={forceCloseReason}
                    onChange={(event) => setForceCloseReason(event.target.value)}
                    placeholder="Ej. terminal sin acceso, diferencia no conciliada..."
                    required
                  />
                </label>
              ) : null}
          <div className="cash-movements">
            <div className="cash-movements__header">
              <h4>Movimientos de caja</h4>
              <div className="cash-movements__actions">
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => handleAddCashMovement('IN')}
                  disabled={isLoading}
                >
                  Agregar ingreso
                </button>
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => handleAddCashMovement('OUT')}
                  disabled={isLoading}
                >
                  Agregar egreso
                </button>
              </div>
            </div>
            {cashMovements.length === 0 ? (
              <p className="muted">Registra ingresos o egresos puntuales durante el turno.</p>
            ) : (
              <div className="cash-movements__list">
                {cashMovements.map((movement, index) => (
                  <div key={movement.id} className="cash-movements__row">
                    <select
                      value={movement.type}
                      onChange={(event) =>
                        handleUpdateCashMovement(index, { type: event.target.value as 'IN' | 'OUT' })
                      }
                    >
                      <option value="IN">Ingreso</option>
                      <option value="OUT">Egreso</option>
                    </select>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={movement.amount}
                      onChange={(event) => handleUpdateCashMovement(index, { amount: event.target.value })}
                      placeholder="Monto"
                    />
                    <input
                      type="text"
                      value={movement.note}
                      onChange={(event) => handleUpdateCashMovement(index, { note: event.target.value })}
                      placeholder="Nota opcional"
                    />
                    <button
                      type="button"
                      className="ghost-button ghost-button--danger"
                      onClick={() => handleRemoveCashMovement(index)}
                      aria-label="Eliminar movimiento"
                    >
                      Quitar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div>
            <button type="submit" disabled={isLoading}>
              {isLoading ? 'Cerrando...' : 'Cerrar turno'}
            </button>
            <button
              type="button"
              className="button button--secondary"
              onClick={() => {
                setSessionToClose(null);
                setClosingFloat('');
                setClosingCashIn('0');
                setClosingCashOut('0');
                setClosingTolerance(String(DEFAULT_CASH_TOLERANCE));
                setClosingNote('');
                setCashMovements([]);
                setClosingSummary(null);
              }}
              disabled={isLoading}
            >
              Cancelar
            </button>
              </div>
            </form>
          </div>
        ) : null}

        {activePage === 'close-session' && closingSummary ? (
          <div className="card closing-summary">
            <div className="closing-summary__header">
              <h3>Resumen de cierre ({closingSummary.terminalCode})</h3>
              <div className="closing-summary__actions">
                <button type="button" className="ghost-button" onClick={() => setClosingSummary(null)}>
                  Ocultar
                </button>
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => {
                    window.print();
                  }}
                >
                  Imprimir
                </button>
                <button type="button" className="ghost-button" onClick={handleDownloadSummary}>
                  Descargar HTML
                </button>
                <button type="button" className="ghost-button" onClick={handleDownloadCsv}>
                  Descargar CSV
                </button>
                <button type="button" className="ghost-button" onClick={handleDownloadPdf}>
                  Descargar PDF
                </button>
              </div>
            </div>
            <p className="muted">Cerrado el {new Date(closingSummary.closedAt).toLocaleString()}</p>
            {closingSummary.status === 'FORCE_CLOSED' ? (
              <p className="status-message status-message--danger">
                Cierre forzado. Motivo: {closingSummary.forceReason ?? 'Sin motivo registrado'}
              </p>
            ) : null}
            <div className="closing-summary__grid">
              <div className="closing-summary__card">
                <h4>Arqueo de efectivo</h4>
                <dl>
                  <div>
                    <dt>Esperado</dt>
                    <dd>{formatCurrency(closingSummary.expectedCash)}</dd>
                  </div>
                  <div>
                    <dt>Contado</dt>
                    <dd>{formatCurrency(closingSummary.countedCash)}</dd>
                  </div>
                  <div>
                    <dt>Diferencia</dt>
                    <dd>
                      <span className={
                          closingSummary.withinTolerance
                            ? 'status-pill status-pill--ok'
                            : closingSummary.difference < 0
                            ? 'status-pill status-pill--warning'
                            : 'status-pill status-pill--danger'
                        }
                      >
                        {formatCurrency(closingSummary.difference)}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt>Ingresos manuales</dt>
                    <dd>{formatCurrency(closingSummary.manualCashIn)}</dd>
                  </div>
                  <div>
                    <dt>Egresos manuales</dt>
                    <dd>{formatCurrency(closingSummary.manualCashOut)}</dd>
                  </div>
                  <div>
                    <dt>Tolerancia</dt>
                    <dd>{formatCurrency(closingSummary.tolerance)}</dd>
                  </div>
                </dl>
                <p className={
                    closingSummary.withinTolerance
                      ? 'status-message status-message--ok'
                      : closingSummary.difference < 0
                      ? 'status-message status-message--warning'
                      : 'status-message status-message--danger'
                  }
                >
                  {closingSummary.withinTolerance
                    ? 'La diferencia se encuentra dentro de la tolerancia definida.'
                    : closingSummary.difference < 0
                    ? 'Se detecta faltante de efectivo fuera de tolerancia.'
                    : 'Se detecta sobrante de efectivo fuera de tolerancia.'}
                </p>
              </div>

              <div className="closing-summary__card">
                <h4>Ventas del turno</h4>
                <dl>
                  <div>
                    <dt>Ventas netas</dt>
                    <dd>{formatCurrency(closingSummary.netSales)}</dd>
                  </div>
                  <div>
                    <dt>Impuestos</dt>
                    <dd>{formatCurrency(closingSummary.taxTotal)}</dd>
                  </div>
                  <div>
                    <dt>Devoluciones</dt>
                    <dd>{formatCurrency(closingSummary.refundTotal)}</dd>
                  </div>
                  <div>
                    <dt>Propinas</dt>
                    <dd>{formatCurrency(closingSummary.totalTips)}</dd>
                  </div>
                </dl>
              </div>

              {closingSummary.paymentsBreakdown ? (
                <div className="closing-summary__card">
                  <h4>Pagos por metodo</h4>
                  <ul className="closing-summary__list">
                    {Object.entries(closingSummary.paymentsBreakdown).map(([method, amount]) => (
                      <li key={method}>
                        <span>{method}</span>
                        <strong>{formatCurrency(amount)}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {closingSummary.refundsBreakdown && Object.keys(closingSummary.refundsBreakdown).length > 0 ? (
                <div className="closing-summary__card">
                  <h4>Reembolsos por metodo</h4>
                  <ul className="closing-summary__list">
                    {Object.entries(closingSummary.refundsBreakdown).map(([method, amount]) => (
                      <li key={`refund-${method}`}>
                        <span>{method}</span>
                        <strong>{formatCurrency(amount)}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}

              {closingSummary.tipsBreakdown && Object.keys(closingSummary.tipsBreakdown).length > 0 ? (
                <div className="closing-summary__card">
                  <h4>Propinas por metodo</h4>
                  <ul className="closing-summary__list">
                    {Object.entries(closingSummary.tipsBreakdown).map(([method, amount]) => (
                      <li key={`tips-${method}`}>
                        <span>{method}</span>
                        <strong>{formatCurrency(amount)}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>

            {closingSummary.movements && closingSummary.movements.length > 0 ? (
              <div className="closing-summary__card closing-summary__card--wide">
                <h4>Movimientos registrados</h4>
                <div className="cash-movements-table">
                  <div className="cash-movements-table__header">
                    <span>Tipo</span>
                    <span>Monto</span>
                    <span>Nota</span>
                  </div>
                  {closingSummary.movements.map((movement, index) => (
                    <div key={`${movement.type}-${index}`} className="cash-movements-table__row">
                      <span>{movement.type === 'IN' ? 'Ingreso' : 'Egreso'}</span>
                      <span>{formatCurrency(movement.amount)}</span>
                      <span>{movement.note || 'Sin nota'}</span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}

        {activePage === 'history' && canViewSessions ? (
          <div className="card" id="history">
            <h2>Cierre diario (según último historial)</h2>
            {historySessions.length === 0 ? (
              <p className="muted">
                Ejecuta una búsqueda en el historial para generar el resumen diario.
              </p>
            ) : dailyReport.sessionsConsidered === 0 ? (
              <p className="muted">
                No hay cierres completados en el rango seleccionado. Los turnos abiertos se listan aparte.
              </p>
            ) : (
              <Fragment>
                <div className="daily-summary__grid">
                  <div className="daily-summary__card">
                    <h4>Sesiones</h4>
                    <dl>
                      <div>
                        <dt>Cerradas</dt>
                        <dd>{dailyReport.closedCount}</dd>
                      </div>
                      <div>
                        <dt>Forzadas</dt>
                        <dd>{dailyReport.forcedCount}</dd>
                      </div>
                      <div>
                        <dt>Total incluidas</dt>
                        <dd>{dailyReport.sessionsConsidered}</dd>
                      </div>
                    </dl>
                  </div>
                  <div className="daily-summary__card">
                    <h4>Ventas</h4>
                    <dl>
                      <div>
                        <dt>Ventas netas</dt>
                        <dd>{formatCurrency(dailyReport.netSales)}</dd>
                      </div>
                      <div>
                        <dt>Impuestos</dt>
                        <dd>{formatCurrency(dailyReport.taxTotal)}</dd>
                      </div>
                      <div>
                        <dt>Devoluciones</dt>
                        <dd>{formatCurrency(dailyReport.refundTotal)}</dd>
                      </div>
                    </dl>
                  </div>
                  <div className="daily-summary__card">
                    <h4>Caja</h4>
                    <dl>
                      <div>
                        <dt>Efectivo esperado</dt>
                        <dd>{formatCurrency(dailyReport.expectedCash)}</dd>
                      </div>
                      <div>
                        <dt>Efectivo contado</dt>
                        <dd>{formatCurrency(dailyReport.countedCash)}</dd>
                      </div>
                      <div>
                        <dt>Diferencia</dt>
                        <dd>{formatCurrency(dailyReport.difference)}</dd>
                      </div>
                      <div>
                        <dt>Ingresos manuales</dt>
                        <dd>{formatCurrency(dailyReport.manualCashIn)}</dd>
                      </div>
                      <div>
                        <dt>Egresos manuales</dt>
                        <dd>{formatCurrency(dailyReport.manualCashOut)}</dd>
                      </div>
                      <div>
                        <dt>Tolerancia promedio</dt>
                        <dd>{formatCurrency(dailyReport.averageTolerance)}</dd>
                      </div>
                      <div>
                        <dt>Propinas totales</dt>
                        <dd>{formatCurrency(dailyReport.totalTips)}</dd>
                      </div>
                    </dl>
                  </div>
                  {Object.keys(dailyReport.paymentsBreakdown).length > 0 ? (
                    <div className="daily-summary__card">
                      <h4>Pagos por metodo</h4>
                      <ul className="daily-summary__list">
                        {Object.entries(dailyReport.paymentsBreakdown).map(([method, amount]) => (
                          <li key={method}>
                            <span>{method}</span>
                            <strong>{formatCurrency(amount)}</strong>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  {Object.keys(dailyReport.tipsBreakdown).length > 0 ? (
                    <div className="daily-summary__card">
                      <h4>Propinas por metodo</h4>
                      <ul className="daily-summary__list">
                        {Object.entries(dailyReport.tipsBreakdown).map(([method, amount]) => (
                          <li key={`daily-tips-${method}`}>
                            <span>{method}</span>
                            <strong>{formatCurrency(amount)}</strong>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
                {dailyReport.openCount > 0 ? (
                  <p className="muted">
                    Hay {dailyReport.openCount} turno(s) abierto(s) en el resultado actual; no se incluyen en el
                    consolidado.
                  </p>
                ) : null}
              </Fragment>
            )}
          </div>
        ) : null}

        {activePage === 'history' && (
        <div className="card">
          <h2>Historial de turnos</h2>
          {!canViewSessions ? (
            <p className="muted">No cuentas con permisos para consultar el historial de turnos.</p>
          ) : (
            <Fragment>
              <form className="form-grid" onSubmit={handleHistorySearch}>
                <label>
                  Terminal
                  <select
                    value={historyFilters.terminalId}
                    onChange={(event) =>
                      setHistoryFilters((current) => ({ ...current, terminalId: event.target.value }))
                    }
                  >
                    <option value="">Todas</option>
                    {terminals.map((terminal) => (
                      <option key={terminal.id} value={terminal.id}>
                        {terminal.code} {terminal.label ? `(${terminal.label})` : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Estado
                  <select
                    value={historyFilters.status}
                    onChange={(event) =>
                      setHistoryFilters((current) => ({ ...current, status: event.target.value }))
                    }
                  >
                    <option value="">Todos</option>
                    <option value="OPEN">Abiertos</option>
                    <option value="CLOSED">Cerrados</option>
                    <option value="FORCE_CLOSED">Forzados</option>
                  </select>
                </label>
                <label>
                  Usuario (ID)
                  <input
                    value={historyFilters.userId}
                    onChange={(event) =>
                      setHistoryFilters((current) => ({ ...current, userId: event.target.value }))
                    }
                    placeholder="UUID del usuario"
                  />
                </label>
                <label>
                  Desde
                  <input type="date"
                    value={historyFilters.from}
                    onChange={(event) =>
                      setHistoryFilters((current) => ({ ...current, from: event.target.value }))
                    }
                  />
                </label>
                <label>
                  Hasta
                  <input type="date"
                    value={historyFilters.to}
                    onChange={(event) =>
                      setHistoryFilters((current) => ({ ...current, to: event.target.value }))
                    }
                  />
                </label>
                <div className="history-actions">
                  <button type="submit" disabled={isLoadingHistory || isLoading}>
                    Buscar
                  </button>
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={handleClearHistoryFilters}
                    disabled={isLoadingHistory || isLoading}
                  >
                    Limpiar
                  </button>
                </div>
              </form>
              {historyError && <p className="error-text">{historyError}</p>}
              {isLoadingHistory ? (
                <p className="muted">Cargando historial...</p>
              ) : historySessions.length === 0 ? (
                <p className="muted">No se encontraron turnos con los criterios seleccionados.</p>
              ) : (
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Terminal</th>
                        <th>Operador</th>
                        <th>Estado</th>
                        <th>Apertura</th>
                        <th>Cierre</th>
                        <th>Diferencia</th>
                        <th>Acciones</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historySessions.map((session) => (
                        <tr key={session.id}>
                          <td>
                            <strong>{session.terminal.code}</strong>
                            {session.terminal.label ? (
                              <div className="text-muted">{session.terminal.label}</div>
                            ) : null}
                          </td>
                          <td>
                            <strong>{session.user.name}</strong>
                            <div className="text-muted">{session.user.email}</div>
                          </td>
                          <td>
                            {formatSessionStatus(session.status)}
                            {session.forceClosedReason ? (
                              <div className="text-muted">Motivo: {session.forceClosedReason}</div>
                            ) : null}
                          </td>
                          <td>{new Date(session.openedAt).toLocaleString()}</td>
                          <td>{session.closedAt ? new Date(session.closedAt).toLocaleString() : '--'}</td>
                          <td className="numeric">
                            {session.cashDiff !== null && session.cashDiff !== undefined
                              ? formatCurrency(session.cashDiff)
                              : '--'}
                          </td>
                          <td>
                            <div className="history-actions-row">
                              {session.status === 'OPEN' ? (
                                <Fragment>
                                  {canCloseSession ? (
                                    <button
                                      type="button"
                                      className="ghost-button"
                                      onClick={() => handleCloseSessionClick(session)}
                                      disabled={isLoading}
                                    >
                                      Cerrar
                                    </button>
                                  ) : null}
                                  {canOverrideSession ? (
                                    <button
                                      type="button"
                                      className="ghost-button"
                                      onClick={() => handleForceCloseSessionClick(session)}
                                      disabled={isLoading}
                                    >
                                      Forzar
                                    </button>
                                  ) : null}
                                </Fragment>
                              ) : canOverrideSession ? (
                                <button
                                  type="button"
                                  className="ghost-button"
                                  onClick={() => handleReopenSession(session)}
                                  disabled={isLoading}
                                >
                                  Reabrir
                                </button>
                              ) : (
                                <span className="muted">Sin acciones</span>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Fragment>
          )}
        </div>
        )}

      </section>
      )}

      {activePage === 'new-sale' && (
      <section className="grid">
        <div className="card" id="new-sale">
          <h2>Nueva venta</h2>
          <form onSubmit={handleCreateSale} className="sale-form">
            {sessions.length === 0 ? (
              <p className="status-message status-message--warning">Abre un turno activo para registrar ventas.</p>
            ) : null}
            <div className="form-grid">
              <label>
                Turno
                <select value={saleSessionId} onChange={(event) => setSaleSessionId(event.target.value)} required>
                  <option value="">Selecciona un turno</option>
                  {sessions.map((session) => (
                    <option key={session.id} value={session.id}>
                      {session.terminal.code} - {new Date(session.openedAt).toLocaleTimeString()}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Cliente
                <select value={saleCustomerId} onChange={(event) => setSaleCustomerId(event.target.value)}>
                  <option value="">Consumidor final</option>
                  {customers.map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Recibo manual
                <input value={saleManualReceipt} onChange={(event) => setSaleManualReceipt(event.target.value)} />
              </label>
              <label>
                Tasa IVA %
                <input
                  type="number"
                  min="0"
                  max="100"
                  value={saleTaxRatePct}
                  onChange={(event) => setSaleTaxRatePct(Number(event.target.value) || 0)}
                />
              </label>
            </div>

            <div className="payments-block">
              <div className="payments-block__header">
                <h3>Pagos</h3>
                <button type="button" className="ghost-button" onClick={handleAddPaymentRow}>
                  Agregar pago
                </button>
              </div>
              <div className="table-wrapper table-wrapper--flush">
                <table className="sale-payments">
                  <thead>
                    <tr>
                      <th>Metodo</th>
                      <th>Monto</th>
                      <th>Propina</th>
                      <th>Moneda</th>
                      <th>Tipo cambio</th>
                      <th>Referencia</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {salePayments.map((payment) => {
                      const canRemove = salePayments.length > 1;
                      return (
                        <tr key={payment.id}>
                          <td>
                            <select
                              value={payment.method}
                              onChange={(event) =>
                                handlePaymentChange(payment.id, {
                                  method: event.target.value as PaymentMethod
                                })
                              }
                            >
                              <option value="CASH">Efectivo</option>
                              <option value="TRANSFER">Transferencia</option>
                              <option value="CARD">Tarjeta</option>
                            </select>
                          </td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={payment.amount}
                              onChange={(event) =>
                                handlePaymentChange(payment.id, { amount: event.target.value })
                              }
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={payment.tipAmount}
                              onChange={(event) =>
                                handlePaymentChange(payment.id, { tipAmount: event.target.value })
                              }
                            />
                          </td>
                          <td>
                            <input
                              value={payment.currencyCode}
                              maxLength={3}
                              onChange={(event) =>
                                handlePaymentChange(payment.id, {
                                  currencyCode: event.target.value.toUpperCase()
                                })
                              }
                              placeholder="Ej. USD"
                            />
                          </td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              step="0.0001"
                              value={payment.exchangeRate}
                              onChange={(event) =>
                                handlePaymentChange(payment.id, { exchangeRate: event.target.value })
                              }
                            />
                          </td>
                          <td>
                            <input
                              value={payment.reference}
                              onChange={(event) =>
                                handlePaymentChange(payment.id, { reference: event.target.value })
                              }
                              placeholder="Voucher, autorizacion..."
                            />
                          </td>
                          <td className="numeric">
                            <button
                              type="button"
                              className="ghost-button"
                              onClick={() => handleRemovePaymentRow(payment.id)}
                              disabled={!canRemove}
                            >
                              Quitar
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="payments-summary">
                <div className="payments-summary__item">
                  <span className="payments-summary__label">Suma de pagos</span>
                  <strong className="payments-summary__value">{formatCurrency(paymentTotals.amount)}</strong>
                  <small className="payments-summary__hint">
                    Total esperado: {formatCurrency(totals.netAmount)}
                  </small>
                  <small
                    className={`payments-summary__status ${
                      paymentsAreBalanced ? 'payments-summary__status--ok' : 'payments-summary__status--warn'
                    }`}
                  >
                    {paymentsAreBalanced
                      ? 'Pagos balanceados'
                      : `Diferencia: ${formatCurrency(paymentDifference)}`}
                  </small>
                </div>
                <div className="payments-summary__item">
                  <span className="payments-summary__label">Propinas</span>
                  <strong className="payments-summary__value">{formatCurrency(paymentTotals.tip)}</strong>
                </div>
              </div>
            </div>

            <div className="inline-checkbox">
              <input
                id="sale-create-order"
                type="checkbox"
                checked={saleCreateOrder}
                onChange={(event) => setSaleCreateOrder(event.target.checked)}
              />
              <label htmlFor="sale-create-order">
                Registrar venta en el ERP (crea orden y factura automaticamente)
              </label>
            </div>

            <table className="sale-items">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Cantidad</th>
                  <th>Precio</th>
                  <th>Descuento</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {saleItems.map((item, index) => (
                  <tr key={index}>
                    <td>
                      <select
                        value={item.productId ?? ''}
                        onChange={(event) => handleSaleItemChange(index, 'productId', event.target.value)}
                      >
                        <option value="">Selecciona un producto</option>
                        {products.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.name} - {product.unitPrice?.toFixed(2) ?? '0.00'}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input type="number"
                        min="1"
                        value={item.quantity}
                        onChange={(event) => handleSaleItemChange(index, 'quantity', event.target.value)}
                      />
                    </td>
                    <td>
                      <input type="number"
                        min="0"
                        step="0.01"
                        value={item.unitPrice ?? ''}
                        onChange={(event) => handleSaleItemChange(index, 'unitPrice', event.target.value)}
                      />
                    </td>
                    <td>
                      <input type="number"
                        min="0"
                        step="0.01"
                        value={item.discountAmount}
                        onChange={(event) => handleSaleItemChange(index, 'discountAmount', event.target.value)}
                      />
                    </td>
                    <td>
                      <button type="button" className="ghost-button" onClick={() => handleRemoveSaleItem(index)}>
                        Quitar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="button-row">
              <button type="button" className="ghost-button" onClick={handleAddSaleItem}>
                Anadir producto
              </button>
              <button type="submit" disabled={isLoading}>
                {isLoading ? 'Registrando...' : 'Registrar venta'}
              </button>
            </div>
            {formError && <p className="error-text">{formError}</p>}
            <div className="totals">
              <p>Subtotal: {totals.netBeforeTax.toFixed(2)}</p>
              <p>IVA: {totals.taxAmount.toFixed(2)}</p>
              <p>Total: {totals.netAmount.toFixed(2)}</p>
            </div>
          </form>
        </div>
        <div className="card">
          <h2>Ventas recientes</h2>
          {!canViewSales ? (
            <p className="muted">No cuentas con permisos para ver las ventas.</p>
          ) : recentSales.length === 0 ? (
            <p className="muted">Aun no se registran ventas.</p>
          ) : (
            <div className="table-wrapper">
              <table className="sales-table">
                <thead>
                  <tr>
                    <th>Ticket</th>
                    <th>Total neto</th>
                    <th>Fecha</th>
                    <th>Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {recentSales.map((sale) => {
                    const isExpanded = expandedSaleId === sale.id;
                    const saleDetails = saleDetailsCache[sale.id];
                    return (
                      <Fragment key={sale.id}>
                        <tr>
                          <td>{sale.receiptNumber}</td>
                          <td className="numeric">{sale.netAmount.toFixed(2)}</td>
                          <td>{new Date(sale.occurredAt).toLocaleString()}</td>
                          <td>
                            <button
                              type="button"
                              className="ghost-button"
                              onClick={() => handleToggleSaleDetails(sale.id)}
                              aria-expanded={isExpanded}
                            >
                              {isExpanded ? 'Ocultar' : 'Ver'}
                            </button>
                          </td>
                        </tr>
                        {isExpanded ? (
                          <tr className="sale-details-row">
                            <td colSpan={4}>
                              <div className="sale-details">
                                {saleDetailsLoadingId === sale.id && <p className="muted">Cargando...</p>}
                                {saleDetailsError && <p className="error-text">{saleDetailsError}</p>}
                                {saleDetails && (
                                  <Fragment>
                                    {saleDetails.session.status !== 'OPEN' ? (
                                      userCanOverride ? (
                                        <p className="status-message status-message--info">
                                          Turno cerrado. Vista solo lectura disponible para administradores.
                                        </p>
                                      ) : (
                                        <p className="status-message status-message--warning">
                                          Turno cerrado: la reimpresion del ticket no esta permitida.
                                        </p>
                                      )
                                    ) : null}
                                    <p>Cliente: {saleDetails.customer?.name ?? 'Consumidor final'}</p>
                                    <h4>Productos</h4>
                                    <ul>
                                      {saleDetails.items.map((item) => (
                                        <li key={item.id}>
                                          {item.product?.name ?? item.productId} - {item.quantity} x{' '}
                                          {item.unitPrice.toFixed(2)}
                                        </li>
                                      ))}
                                    </ul>
                                    <h4>Pagos</h4>
                                    <ul>
                                      {saleDetails.payments.map((payment) => (
                                        <li key={payment.id}>
                                          {payment.method} - {payment.amount.toFixed(2)}
                                          {payment.currencyCode ? ` ${payment.currencyCode}` : ''}
                                          {payment.tipAmount && payment.tipAmount > 0
                                            ? ` (Propina: ${payment.tipAmount.toFixed(2)}${
                                                payment.currencyCode ? ` ${payment.currencyCode}` : ''
                                              })`
                                            : ''}
                                          {payment.exchangeRate
                                            ? ` (TC: ${payment.exchangeRate.toFixed(4)})`
                                            : ''}
                                          {payment.reference ? ` (Ref: ${payment.reference})` : ''}
                                        </li>
                                      ))}
                                    </ul>
                                  </Fragment>
                                )}
                              </div>
                            </td>
                          </tr>
                        ) : null}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
      )}

      {activePage === 'returns' && canProcessReturns ? (
        <section className="grid">
          <div className="card" id="returns">
            <h2>Registrar devolucion</h2>
            <form className="return-search" onSubmit={handleSearchReturnSale}>
              <label>
                Ticket (recibo) o UUID
                <div className="return-search__row">
                  <input
                    value={returnSearchValue}
                    onChange={(event) => setReturnSearchValue(event.target.value)}
                    placeholder="Ej. POS-0001 o 3b4d..."
                  />
                  <button type="submit" disabled={isSearchingReturn || !returnSearchValue.trim()}>
                    {isSearchingReturn ? 'Buscando...' : 'Buscar'}
                  </button>
                  {returnSale ? (
                    <button type="button" className="ghost-button" onClick={handleClearReturnForm}>
                      Limpiar
                    </button>
                  ) : null}
                </div>
              </label>
              <p className="muted">
                Solo se permiten devoluciones mientras el turno original sigue abierto.
              </p>
            </form>
            {!returnSale ? (
              <p className="muted">Busca un ticket para iniciar el proceso de devolucion.</p>
            ) : (
              <form className="return-form" onSubmit={handleSubmitReturn}>
                <div className="return-sale-summary">
                  <div>
                    <strong>Ticket</strong>
                    <span>{returnSale.receiptNumber}</span>
                  </div>
                  <div>
                    <strong>Terminal</strong>
                    <span>{returnSale.session.terminal.code}</span>
                  </div>
                  <div>
                    <strong>Fecha</strong>
                    <span>{new Date(returnSale.occurredAt).toLocaleString()}</span>
                  </div>
                  <div>
                    <strong>Turno</strong>
                    <span>{returnSale.session.id.slice(0, 8)}...</span>
                  </div>
                </div>
                {!returnSessionOpen ? (
                  <p className="status-message status-message--warning">
                    El turno original esta cerrado. Reabre el turno antes de registrar devoluciones.
                  </p>
                ) : null}
                <div className="table-wrapper">
                  <table className="return-items-table">
                    <thead>
                      <tr>
                        <th>Producto</th>
                        <th>Vendido</th>
                        <th>Devuelto</th>
                        <th>Disponible</th>
                        <th>Devolver</th>
                      </tr>
                    </thead>
                    <tbody>
                      {returnLines.map((line) => (
                        <tr key={line.id}>
                          <td>
                            <strong>{line.product?.name ?? line.productId}</strong>
                            {line.product?.sku ? <div className="text-muted">{line.product.sku}</div> : null}
                          </td>
                          <td className="numeric">{line.quantity}</td>
                          <td className="numeric">{line.alreadyReturned}</td>
                          <td className="numeric">{line.available}</td>
                          <td>
                            <input
                              type="number"
                              min="0"
                              max={line.available}
                              value={line.selected || 0}
                              onChange={(event) =>
                                handleReturnQuantityChange(line.id, Number(event.target.value), line.available)
                              }
                              disabled={line.available === 0}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="return-controls">
                  <button
                    type="button"
                    className="ghost-button"
                    onClick={handleSelectAllReturnLines}
                    disabled={returnLines.every((line) => line.available === 0)}
                  >
                    Seleccionar todo
                  </button>
                  <button type="button" className="ghost-button" onClick={() => setReturnSelections({})}>
                    Limpiar cantidades
                  </button>
                </div>
                <div className="form-grid">
                  <label>
                    Metodo de reembolso
                    <select
                      value={returnRefundMethod}
                      onChange={(event) => setReturnRefundMethod(event.target.value as PaymentMethod)}
                    >
                      <option value="CASH">Efectivo</option>
                      <option value="TRANSFER">Transferencia</option>
                      <option value="CARD">Tarjeta</option>
                    </select>
                  </label>
                  <label>
                    Monto manual (opcional)
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={returnOverrideAmount}
                      onChange={(event) => setReturnOverrideAmount(event.target.value)}
                      placeholder={formatCurrency(returnEstimates.total)}
                    />
                    <small className="text-muted">
                      Deja vacio para usar el calculo automatico ({formatCurrency(returnEstimates.total)}).
                    </small>
                  </label>
                  <label>
                    Observacion
                    <textarea
                      rows={2}
                      value={returnNote}
                      onChange={(event) => setReturnNote(event.target.value)}
                      placeholder="Motivo o comentarios"
                    />
                  </label>
                  <label>
                    Referencia
                    <input
                      value={returnReference}
                      onChange={(event) => setReturnReference(event.target.value)}
                      placeholder="Voucher, folio, etc."
                    />
                  </label>
                </div>
                <div className="return-totals">
                  <div>
                    <span>Neto</span>
                    <strong>{formatCurrency(returnEstimates.net)}</strong>
                  </div>
                  <div>
                    <span>Impuestos</span>
                    <strong>{formatCurrency(returnEstimates.tax)}</strong>
                  </div>
                  <div>
                    <span>Total estimado</span>
                    <strong>{formatCurrency(returnEstimates.total)}</strong>
                  </div>
                </div>
                {returnSale.returns && returnSale.returns.length > 0 ? (
                  <details className="return-history">
                    <summary>Devoluciones previas ({returnSale.returns.length})</summary>
                    <ul>
                      {returnSale.returns.map((posReturn) => (
                        <li key={posReturn.id}>
                          {new Date(posReturn.createdAt ?? returnSale.occurredAt).toLocaleString()} -{' '}
                          {posReturn.refundMethod}: {formatCurrency(posReturn.refundAmount)}
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
                {returnFormError && <p className="error-text">{returnFormError}</p>}
                {returnSuccessMessage ? (
                  <p className="status-message status-message--ok">{returnSuccessMessage}</p>
                ) : null}
                <div className="button-row">
                  <button
                    type="submit"
                    className="primary"
                    disabled={
                      isSubmittingReturn || !returnSessionOpen || selectedReturnLines.length === 0
                    }
                  >
                    {isSubmittingReturn ? 'Registrando...' : 'Registrar devolucion'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      ) : null}
    </div>
  );
};

export default App;































