/// <reference types="vitest" />

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';

import App from '../App';
import type { PosSession, PosTerminal } from '../types';

const login = vi.fn();
const fetchProfile = vi.fn();
const fetchTerminals = vi.fn();
const fetchOpenSessions = vi.fn();
const fetchProducts = vi.fn();
const fetchCustomers = vi.fn();
const fetchRecentSales = vi.fn();
const fetchSaleById = vi.fn();
const createTerminal = vi.fn();
const createTerminalSession = vi.fn();
const createSale = vi.fn();
const closeTerminalSession = vi.fn();

vi.mock('../api', () => ({
  login: (...args: unknown[]) => login(...args),
  fetchProfile: (...args: unknown[]) => fetchProfile(...args),
  fetchTerminals: (...args: unknown[]) => fetchTerminals(...args),
  fetchOpenSessions: (...args: unknown[]) => fetchOpenSessions(...args),
  fetchProducts: (...args: unknown[]) => fetchProducts(...args),
  fetchCustomers: (...args: unknown[]) => fetchCustomers(...args),
  fetchRecentSales: (...args: unknown[]) => fetchRecentSales(...args),
  fetchSaleById: (...args: unknown[]) => fetchSaleById(...args),
  createTerminal: (...args: unknown[]) => createTerminal(...args),
  createTerminalSession: (...args: unknown[]) => createTerminalSession(...args),
  createSale: (...args: unknown[]) => createSale(...args),
  closeTerminalSession: (...args: unknown[]) => closeTerminalSession(...args)
}));

describe('POS session flows', () => {
  const terminal: PosTerminal = {
    id: 'terminal-1',
    code: 'T-001',
    label: 'Principal',
    status: 'ACTIVE',
    isPrimary: true,
    warehouse: null,
    sessions: []
  };

  const openSession: PosSession = {
    id: 'session-1',
    terminalId: terminal.id,
    userId: 'user-1',
    openedAt: '2025-02-01T08:00:00.000Z',
    status: 'OPEN',
    openingFloat: 100,
    openingNote: 'Fondo inicial',
    terminal: { id: terminal.id, code: terminal.code, label: terminal.label ?? undefined },
    user: { id: 'user-1', name: 'Ana Cajera', email: 'ana@example.com' },
    expectedCash: 115,
    cashDiff: null,
    manualCashIn: 5,
    manualCashOut: 0,
    cashTolerance: 10
  };

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('erp-pos-token', 'test-token');

    fetchProfile.mockResolvedValue({
      id: 'user-1',
      email: 'ana@example.com',
      name: 'Ana Cajera',
      role: 'manager',
      permissions: [
        'pos.terminals.read',
        'pos.terminals.manage',
        'pos.sessions.read',
        'pos.sessions.open',
        'pos.sessions.close',
        'pos.sales.read',
        'pos.sales.create',
        'pos.sales.retrieve'
      ],
      roles: [],
      createdAt: '2025-01-01T00:00:00.000Z'
    });
    fetchTerminals.mockResolvedValue([terminal]);
    fetchOpenSessions.mockResolvedValue([openSession]);
    fetchProducts.mockResolvedValue([]);
    fetchCustomers.mockResolvedValue([]);
    fetchRecentSales.mockResolvedValue([]);
    fetchSaleById.mockResolvedValue(null);
    createTerminal.mockResolvedValue(terminal);
    createTerminalSession.mockResolvedValue(openSession);
    createSale.mockResolvedValue(null);

    closeTerminalSession.mockImplementation(async (_token: string, _sessionId: string) => ({
      ...openSession,
      status: 'CLOSED',
      closingFloat: 120,
      closingNote: 'Arqueo ok',
      manualCashIn: 15,
      manualCashOut: 5,
      cashDiff: 5,
      expectedCash: 115,
      cashTolerance: 12
    }));
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('submits the closing form and shows closing summary', async () => {
    render(<App />);

    const countInput = await screen.findByLabelText('Conteo de efectivo');
    await userEvent.clear(countInput);
    await userEvent.type(countInput, '120');

    const cashInInput = screen.getByLabelText('Ingresos manuales');
    await userEvent.clear(cashInInput);
    await userEvent.type(cashInInput, '15');

    const cashOutInput = screen.getByLabelText('Egresos manuales');
    await userEvent.clear(cashOutInput);
    await userEvent.type(cashOutInput, '5');

    const toleranceInput = screen.getByLabelText('Tolerancia permitida');
    await userEvent.clear(toleranceInput);
    await userEvent.type(toleranceInput, '8');

    const noteField = screen.getByLabelText('Observacion de cierre');
    await userEvent.clear(noteField);
    await userEvent.type(noteField, 'Arqueo ok');

    const closeForm = countInput.closest('form');
    expect(closeForm).not.toBeNull();
    const submitButton = within(closeForm as HTMLFormElement).getByRole('button', {
      name: /^Cerrar turno$/i
    });
    await userEvent.click(submitButton);

    await waitFor(() =>
      expect(closeTerminalSession).toHaveBeenCalledWith('test-token', 'session-1', {
        closingFloat: 120,
        cashInAdjustments: 15,
        cashOutAdjustments: 5,
        tolerance: 8,
        note: 'Arqueo ok'
      })
    );

    expect(await screen.findByText(/Resumen de cierre \(T-001\)/i)).toBeInTheDocument();
    expect(screen.getByText('Diferencia: 5.00')).toBeInTheDocument();
    expect(
      screen.getByText('La diferencia se encuentra dentro de la tolerancia.')
    ).toBeInTheDocument();
  });
});
