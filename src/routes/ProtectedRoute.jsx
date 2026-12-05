import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { getHomePath } from '../utils/roles.js';

/**
 * Wrap future private pages with this route.
 *   <Route element={<ProtectedRoute allowedRoles={[ROLES.OWNER]} />}> ... </Route>
 * Role checks here only improve UX; the backend still answers 403.
 * TODO: replace the redirect for a wrong role with the 403 page (see TODO.md).
 */
export default function ProtectedRoute({ allowedRoles }) {
  const { user } = useAuth();
  const location = useLocation();

  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to={getHomePath(user.role)} replace />;
  }
  return <Outlet />;
}
