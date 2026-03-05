import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

interface PublicRouteProps {
    children: React.ReactNode;
}

/**
 * Wraps public-only pages (Login, SignUp, ResetPassword).
 *
 * Best-practice behaviour (mirrors Google/GitHub/Spotify):
 *  - Authenticated users are ALWAYS redirected to /dashboard (or the page
 *    they originally tried to visit before being bounced to login).
 *  - The redirect uses `replace` so the login page is removed from history —
 *    the browser Back button cannot bring an authenticated user back to /login.
 *  - While the session is being restored we show a loading screen to prevent
 *    a flash of the login form before the redirect fires.
 */
export default function PublicRoute({ children }: PublicRouteProps) {
    const { isAuthenticated, isLoading } = useAuth();
    const location = useLocation();

    if (isLoading) {
        return (
            <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '100vh',
                background: 'var(--bg-main)',
                color: 'var(--text-muted)',
                fontSize: '1rem',
            }}>
                Loading…
            </div>
        );
    }

    if (isAuthenticated) {
        // If the user was redirected here from a protected page, send them back
        // to where they originally wanted to go (stored by ProtectedRoute).
        const from = (location.state as { from?: Location })?.from?.pathname ?? '/dashboard';
        return <Navigate to={from} replace />;
    }

    return <>{children}</>;
}
