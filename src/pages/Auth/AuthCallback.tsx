import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { GITHUB_CONNECT_CB_KEY } from '../../services/authService';

// Must match the key in authService.ts
const GITHUB_CB_KEY = 'github_oauth_result';

/**
 * Lives at /auth/callback.
 *
 * Popup scenario — login/signup (window.name === 'github-oauth'):
 *   Backend redirects to ?access_token=...&refresh_token=...
 *   Writes {access_token, refresh_token} to localStorage[GITHUB_CB_KEY], closes popup.
 *
 * Popup scenario — connect/link (window.name === 'github-connect'):
 *   Backend redirects to ?connected=true  (or ?error=...)
 *   Writes {connected: true} to localStorage[GITHUB_CONNECT_CB_KEY], closes popup.
 *
 * Main-tab fallback (popup blocked / direct navigation):
 *   Stores tokens via setUserFromTokens and navigates to /dashboard.
 */
export default function AuthCallback() {
    const [searchParams] = useSearchParams();
    const { setUserFromTokens } = useAuth();
    const navigate = useNavigate();
    const ran = useRef(false);

    useEffect(() => {
        if (ran.current) return;
        ran.current = true;

        const accessToken  = searchParams.get('access_token');
        const refreshToken = searchParams.get('refresh_token');
        const connected    = searchParams.get('connected');
        const error        = searchParams.get('error');

        const isConnectCallback = connected === 'true' || window.name === 'github-connect';
        const isConnectPopup = window.name === 'github-connect';
        const isLoginPopup   = window.name === 'github-oauth' || (!isConnectPopup && window.opener != null);

        // ── Connect / link-account popup ──────────────────────────
        if (isConnectCallback) {
            if (error) {
                localStorage.setItem(GITHUB_CONNECT_CB_KEY, JSON.stringify({ error: decodeURIComponent(error) }));
            } else if (connected === 'true') {
                localStorage.setItem(GITHUB_CONNECT_CB_KEY, JSON.stringify({ connected: true }));
            } else {
                localStorage.setItem(GITHUB_CONNECT_CB_KEY, JSON.stringify({ error: 'GitHub connection failed.' }));
            }
            if (isConnectPopup || window.opener != null) {
                window.close();
            } else {
                void navigate('/project/new/connect', { replace: true });
            }
            return;
        }

        // ── Login / signup popup ───────────────────────────────────
        if (isLoginPopup) {
            if (error) {
                localStorage.setItem(GITHUB_CB_KEY, JSON.stringify({ error: decodeURIComponent(error) }));
            } else if (accessToken && refreshToken) {
                localStorage.setItem(GITHUB_CB_KEY, JSON.stringify({ access_token: accessToken, refresh_token: refreshToken }));
            } else {
                localStorage.setItem(GITHUB_CB_KEY, JSON.stringify({ error: 'Missing tokens in callback URL.' }));
            }
            window.close();
            return;
        }

        // ── Main-tab fallback ──────────────────────────────────────
        if (error) {
            void navigate('/login?error=' + encodeURIComponent(error), { replace: true });
            return;
        }

        if (accessToken && refreshToken) {
            void setUserFromTokens(accessToken, refreshToken).then(() => {
                void navigate('/dashboard', { replace: true });
            }).catch(() => {
                void navigate('/login?error=auth_failed', { replace: true });
            });
        } else {
            void navigate('/login?error=missing_tokens', { replace: true });
        }
    }, [searchParams, setUserFromTokens, navigate]);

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
            Completing sign-in…
        </div>
    );
}
