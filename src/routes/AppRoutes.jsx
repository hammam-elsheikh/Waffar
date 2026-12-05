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
import { ComingSoon } from '../pages/ComingSoon.jsx';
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

          {/* Phase 3+ pages — ComingSoon until their phase lands */}
          <Route path="/inventory" element={<ComingSoon title="المخزون" phase={3} description="قوائم الخامات والدفعات (FEFO) والتنبيهات والجرد." />} />
          <Route path="/purchases" element={<ComingSoon title="المشتريات" phase={3} description="طلبات الشراء والموردين والاستلام." />} />
          <Route path="/menu" element={<ComingSoon title="المنيو" phase={4} description="الأطباق والوصفات وتكلفة كل طبق." />} />
          <Route path="/waste" element={<ComingSoon title="الهدر والتقارير" phase={3} description="سجل الهدر ومراجعة الهدر الجسيم والتقارير." />} />
          <Route path="/settings" element={<ComingSoon title="الإعدادات" phase={5} description="إعدادات الفروع والحدود والإشعارات." />} />
          <Route path="/receiving" element={<ComingSoon title="استلام بضاعة" phase={3} description="استلام طلب شراء وتسجيل الدفعات بتواريخ الصلاحية." />} />
          <Route path="/waste/new" element={<ComingSoon title="تسجيل هدر" phase={3} description="تسجيل هدر خامة مع السبب والكمية." />} />
          <Route path="/stock-count/new" element={<ComingSoon title="بدء جرد" phase={3} description="جرد المخزن ومقارنة الفعلي بالنظري." />} />
        </Route>
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
