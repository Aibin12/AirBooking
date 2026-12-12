import { Navigate, Outlet } from 'react-router-dom';
import { FullPageSpinner } from '../components/Spinner';
import { useAuth } from '../hooks/useAuth';

export function AdminRoute() {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) return <FullPageSpinner />;
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (!user?.is_admin_role) return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
