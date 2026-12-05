import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { getHomePath } from '../utils/roles.js';

/** Login/Register are for signed-out visitors; signed-in users go home. */
export default function GuestRoute() {
  const { user } = useAuth();
  return user ? <Navigate to={getHomePath(user.role)} replace /> : <Outlet />;
}
