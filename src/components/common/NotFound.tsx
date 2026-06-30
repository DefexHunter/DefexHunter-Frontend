import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/useAuth';
import Loading from './Loading';

export default function NotFound() {
    const navigate = useNavigate();
    const { isAuthenticated, isLoading } = useAuth();

    if (isLoading) {
        return <Loading message="Loading content..." />;
    }

    const targetPath = isAuthenticated ? '/dashboard' : '/';
    const targetLabel = isAuthenticated ? 'Go to Dashboard' : 'Go Home';

    return (
        <div className="unified-loading-overlay">
            <div className="unified-loading-container" role="status">
                <h1 style={{ margin: '0 0 0.75rem', color: 'var(--text-main)', fontSize: '1.35rem' }}>
                    Page not found
                </h1>
                <p style={{ margin: '0 0 1.25rem', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                    The page you opened does not exist or is no longer available.
                </p>
                <button className="btn-primary-sm" type="button" onClick={() => { void navigate(targetPath, { replace: true }); }}>
                    {targetLabel}
                </button>
            </div>
        </div>
    );
}
