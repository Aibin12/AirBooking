import { Navigate, Outlet } from 'react-router-dom';
import { FullPageSpinner } from '../components/Spinner';
import { useAuth } from '../hooks/useAuth';

export function GuestRoute() {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) return <FullPageSpinner />;
  if (isAuthenticated) {
    return <Navigate to={user?.is_admin_role ? '/admin' : '/dashboard'} replace />;
  }
  return <Outlet />;
}
