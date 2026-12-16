import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function ProtectedRoute({ children, allowedRoles }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-[#5D6B63]">
        Verifying session...
      </div>
    );
  }

  if (!user) {
    if (location.pathname === '/login') {
      return null;
    }
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const fallbackPath = user.role === 'patient' ? '/' : '/pharmacist';
    if (location.pathname === fallbackPath) {
      return null;
    }
    return <Navigate to={fallbackPath} replace />;
  }

  return children;
}
