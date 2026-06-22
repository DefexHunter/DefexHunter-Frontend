import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { GITHUB_CONNECT_CB_KEY, exchangeGitHubCode } from '../../services/authService';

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
        const code         = searchParams.get('code');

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

        // ── Login / signup callback (popup or main tab) ───────────
        if (error) {
            const decodedError = decodeURIComponent(error);
            if (isLoginPopup) {
                localStorage.setItem(GITHUB_CB_KEY, JSON.stringify({ error: decodedError }));
                window.close();
            } else {
                void navigate('/login?error=' + encodeURIComponent(decodedError), { replace: true });
            }
            return;
        }

        if (code) {
            exchangeGitHubCode(code)
                .then((data) => {
                    const { access_token, refresh_token } = data;
                    if (isLoginPopup) {
                        localStorage.setItem(GITHUB_CB_KEY, JSON.stringify({ access_token, refresh_token }));
                        window.close();
                    } else {
                        void setUserFromTokens(access_token, refresh_token).then(() => {
                            void navigate('/dashboard', { replace: true });
                        }).catch(() => {
                            void navigate('/login?error=auth_failed', { replace: true });
                        });
                    }
                })
                .catch((err: Error) => {
                    const errMsg = err.message || 'Failed to exchange temporary code.';
                    if (isLoginPopup) {
                        localStorage.setItem(GITHUB_CB_KEY, JSON.stringify({ error: errMsg }));
                        window.close();
                    } else {
                        void navigate('/login?error=' + encodeURIComponent(errMsg), { replace: true });
                    }
                });
            return;
        }

        // Fallback for direct token callback (if code is absent but tokens are present)
        if (accessToken && refreshToken) {
            if (isLoginPopup) {
                localStorage.setItem(GITHUB_CB_KEY, JSON.stringify({ access_token: accessToken, refresh_token: refreshToken }));
                window.close();
            } else {
                void setUserFromTokens(accessToken, refreshToken).then(() => {
                    void navigate('/dashboard', { replace: true });
                }).catch(() => {
                    void navigate('/login?error=auth_failed', { replace: true });
                });
            }
            return;
        }

        // Fallback for missing params
        const missingError = 'Missing code or tokens in callback URL.';
        if (isLoginPopup) {
            localStorage.setItem(GITHUB_CB_KEY, JSON.stringify({ error: missingError }));
            window.close();
        } else {
            void navigate('/login?error=' + encodeURIComponent(missingError), { replace: true });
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
