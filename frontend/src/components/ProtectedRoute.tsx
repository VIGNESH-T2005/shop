import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { EmptyState, PageLoader } from './StateViews';
import { LockIcon } from './Icons';
import { Link } from 'react-router-dom';

/** Route guard: requires a signed-in user, and optionally the admin role (role is also enforced on every API call). */
export function ProtectedRoute({ admin = false }: { admin?: boolean }) {
  const { user, status } = useAuth();
  const location = useLocation();

  if (status === 'loading') return <PageLoader label="Checking your session…" />;
  if (!user) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (admin && user.role !== 'admin') {
    return (
      <div className="container-x">
        <EmptyState
          icon={<LockIcon className="h-8 w-8" />}
          title="Admin access only"
          message="This area is restricted to ShopZone administrators. If you believe this is a mistake, contact the store owner."
          action={
            <Link to="/" className="btn-primary">
              Back to store
            </Link>
          }
        />
      </div>
    );
  }
  return <Outlet />;
}
