import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Loading from './Loading';

interface PublicRouteProps {
    children: React.ReactNode;
}

/**
 * Wraps public-only pages (Login, SignUp).
 */
export default function PublicRoute({ children }: PublicRouteProps) {
    const { isAuthenticated, isLoading } = useAuth();
    const location = useLocation();

    if (isLoading) {
        return <Loading message="Loading content…" />;
    }

    if (isAuthenticated) {
        // If the user was redirected here from a protected page, send them back
        // to where they originally wanted to go (stored by ProtectedRoute).
        const from = (location.state as { from?: Location })?.from?.pathname ?? '/dashboard';
        return <Navigate to={from} replace />;
    }

    return <>{children}</>;
}