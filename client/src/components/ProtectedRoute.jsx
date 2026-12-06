import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/useAuth.js';

export function ProtectedRoute({ children, allowedRoles }) {
  const { user, isAuthenticated, isInitializing } = useAuth();

  if (isInitializing) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-16">
        <div className="h-8 w-56 animate-pulse rounded-[2px] bg-[#E4E4E7]" />
        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-3">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-[2px] border border-[#E4E4E7] bg-white"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <Navigate
        to={user.role === 'admin' ? '/admin' : '/workspaces'}
        replace
      />
    );
  }

  return children;
}
