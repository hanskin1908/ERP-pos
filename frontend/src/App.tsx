import { Navigate, Route, Routes } from 'react-router-dom';

import AppLayout from './components/AppLayout';
import ProtectedRoute from './components/ProtectedRoute';
import CrmPage from './pages/Crm';
import DashboardPage from './pages/Dashboard';
import BillingPage from './pages/Billing';
import FinancePage from './pages/Finance';
import InventoryPage from './pages/Inventory';
import LoginPage from './pages/Login';
import ProcurementPage from './pages/Procurement';
import SalesPage from './pages/Sales';
import AdminRolesPage from './pages/AdminRoles';

import './App.css';

const App = () => {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="inventory" element={<InventoryPage />} />
          <Route path="sales" element={<SalesPage />} />
          <Route path="procurement" element={<ProcurementPage />} />
          <Route path="billing" element={<BillingPage />} />
          <Route path="finance" element={<FinancePage />} />
          <Route path="crm" element={<CrmPage />} />
          <Route path="admin/roles" element={<AdminRolesPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

export default App;
