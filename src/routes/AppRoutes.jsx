import { Navigate, Route, Routes } from 'react-router-dom';
import AuthLayout from '../layouts/AuthLayout.jsx';
import { AppLayout } from '../layouts/AppLayout.jsx';
import GuestRoute from './GuestRoute.jsx';
import ProtectedRoute from './ProtectedRoute.jsx';
import Login from '../pages/auth/Login.jsx';
import Register from '../pages/auth/Register.jsx';
import ForgotPassword from '../pages/auth/ForgotPassword.jsx';
import ResetPassword from '../pages/auth/ResetPassword.jsx';
import AcceptInvite from '../pages/auth/AcceptInvite.jsx';
import Profile from '../pages/app/Profile.jsx';
import Forbidden from '../pages/Forbidden.jsx';
import NotFound from '../pages/NotFound.jsx';
import { OwnerDashboard } from '../pages/dashboard/OwnerDashboard.jsx';
import { ManagerDashboard } from '../pages/dashboard/ManagerDashboard.jsx';
import { KeeperDashboard } from '../pages/dashboard/KeeperDashboard.jsx';
import { KitchenDashboard } from '../pages/dashboard/KitchenDashboard.jsx';
import { InventoryPage } from '../pages/app/Inventory.jsx';
import { PurchasesPage } from '../pages/app/Purchases.jsx';
import { PurchaseOrderForm } from '../pages/app/PurchaseOrderForm.jsx';
import { ReceivingPage } from '../pages/app/Receiving.jsx';
import { ReceiveForm } from '../pages/app/ReceiveForm.jsx';
import { WastePage } from '../pages/app/Waste.jsx';
import { WasteForm } from '../pages/app/WasteForm.jsx';
import { StockCountsPage } from '../pages/app/StockCounts.jsx';
import { StockCountForm } from '../pages/app/StockCountForm.jsx';
import { MenuPage } from '../pages/app/Menu.jsx';
import { MenuItemForm } from '../pages/app/MenuItemForm.jsx';
import { SalesPage } from '../pages/app/Sales.jsx';
import { SaleForm } from '../pages/app/SaleForm.jsx';
import { SalesImportPage } from '../pages/app/SalesImport.jsx';
import { ReportsPage } from '../pages/app/Reports.jsx';
import { AdminUsersPage } from '../pages/app/AdminUsers.jsx';
import { AdminUserForm } from '../pages/app/AdminUserForm.jsx';
import { AdminBranchesPage } from '../pages/app/AdminBranches.jsx';
import { AdminBranchForm } from '../pages/app/AdminBranchForm.jsx';
import { AdminSettingsPage } from '../pages/app/AdminSettings.jsx';
import { AdminAuditLogPage } from '../pages/app/AdminAuditLog.jsx';
import { ROLES } from '../utils/roles.js';

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />

      {/* Public (signed-out only) */}
      <Route element={<GuestRoute />}>
        <Route element={<AuthLayout />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/accept-invite" element={<AcceptInvite />} />
        </Route>
      </Route>

      {/* Private: app shell + dashboards (Phase 2) */}
      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route
            path="/dashboard/owner"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.ADMIN]}>
                <OwnerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/manager"
            element={
              <ProtectedRoute allowedRoles={[ROLES.BRANCH_MANAGER]}>
                <ManagerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/keeper"
            element={
              <ProtectedRoute allowedRoles={[ROLES.STORE_KEEPER]}>
                <KeeperDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dashboard/kitchen"
            element={
              <ProtectedRoute allowedRoles={[ROLES.KITCHEN_STAFF]}>
                <KitchenDashboard />
              </ProtectedRoute>
            }
          />
          <Route path="/profile" element={<Profile />} />
          <Route path="/403" element={<Forbidden />} />

          {/* App pages (Phases 3–5) */}
          <Route path="/inventory" element={<InventoryPage />} />
          <Route
            path="/purchases"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.ADMIN, ROLES.BRANCH_MANAGER, ROLES.STORE_KEEPER]}>
                <PurchasesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/purchases/new"
            element={
              <ProtectedRoute allowedRoles={[ROLES.BRANCH_MANAGER]}>
                <PurchaseOrderForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/purchases/:id/edit"
            element={
              <ProtectedRoute allowedRoles={[ROLES.BRANCH_MANAGER]}>
                <PurchaseOrderForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/menu"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.BRANCH_MANAGER, ROLES.KITCHEN_STAFF]}>
                <MenuPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/menu/new"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.BRANCH_MANAGER]}>
                <MenuItemForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/menu/:id/edit"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.BRANCH_MANAGER]}>
                <MenuItemForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sales"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.BRANCH_MANAGER]}>
                <SalesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sales/new"
            element={
              <ProtectedRoute allowedRoles={[ROLES.BRANCH_MANAGER]}>
                <SaleForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sales/import"
            element={
              <ProtectedRoute allowedRoles={[ROLES.BRANCH_MANAGER]}>
                <SalesImportPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reports"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.BRANCH_MANAGER, ROLES.STORE_KEEPER]}>
                <ReportsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/waste"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.BRANCH_MANAGER, ROLES.STORE_KEEPER, ROLES.KITCHEN_STAFF]}>
                <WastePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/waste/new"
            element={
              <ProtectedRoute allowedRoles={[ROLES.BRANCH_MANAGER, ROLES.STORE_KEEPER, ROLES.KITCHEN_STAFF]}>
                <WasteForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/stock-counts"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.BRANCH_MANAGER, ROLES.STORE_KEEPER]}>
                <StockCountsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/stock-count/new"
            element={
              <ProtectedRoute allowedRoles={[ROLES.STORE_KEEPER]}>
                <StockCountForm />
              </ProtectedRoute>
            }
          />
          {/* Admin (Phase 5): owner + system admin only. The backend
              `admin.manage` gate 403s every other role on /admin/*, so the
              route guards match the backend — the permission matrix still
              gives manager VIEW on these modules, which is a known mismatch
              (see TODO §B5e): a manager sees the nav items but lands on /403. */}
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.ADMIN]}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users/new"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.ADMIN]}>
                <AdminUserForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users/:id/edit"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.ADMIN]}>
                <AdminUserForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/branches"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.ADMIN]}>
                <AdminBranchesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/branches/new"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.ADMIN]}>
                <AdminBranchForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/branches/:id/edit"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.ADMIN]}>
                <AdminBranchForm />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/settings"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.ADMIN]}>
                <AdminSettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/audit-log"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.ADMIN]}>
                <AdminAuditLogPage />
              </ProtectedRoute>
            }
          />
          <Route path="/settings" element={<Navigate to="/admin/settings" replace />} />
          <Route
            path="/receiving"
            element={
              <ProtectedRoute allowedRoles={[ROLES.OWNER, ROLES.BRANCH_MANAGER, ROLES.STORE_KEEPER]}>
                <ReceivingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/receiving/new"
            element={
              <ProtectedRoute allowedRoles={[ROLES.BRANCH_MANAGER, ROLES.STORE_KEEPER]}>
                <ReceiveForm />
              </ProtectedRoute>
            }
          />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
