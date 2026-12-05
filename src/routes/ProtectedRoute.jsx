import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';

/**
 * Wrap future private pages with this route.
 *   <Route element={<ProtectedRoute allowedRoles={[ROLES.OWNER]} />}> ... </Route>
 * Wrong role → the 403 page. Role checks here only improve UX; the backend
 * still answers 403.
 */
export default function ProtectedRoute({ allowedRoles }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/403" replace state={{ from: location }} />;
  }
  return <Outlet />;
}
