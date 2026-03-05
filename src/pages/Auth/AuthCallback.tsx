import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

// Must match the key in authService.ts
const GITHUB_CB_KEY = 'github_oauth_result';

/**
 * Lives at /auth/callback.
 *
 * Popup scenario (normal):
 *   Writes {access_token, refresh_token} (or {error}) to localStorage
 *   under GITHUB_CB_KEY, then closes the popup.
 *   The main window's loginWithGitHub() is polling that key and will pick it up.
 *
 * Main-tab fallback (popup was blocked / direct navigation):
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
        const error        = searchParams.get('error');

        // Detect popup: window.name is set to 'github-oauth' by window.open()
        const isPopup = window.name === 'github-oauth' || (window.opener != null);

        if (isPopup) {
            // Write result to localStorage so the main window poll picks it up
            if (error) {
                localStorage.setItem(GITHUB_CB_KEY, JSON.stringify({ error: decodeURIComponent(error) }));
            } else if (accessToken && refreshToken) {
                localStorage.setItem(GITHUB_CB_KEY, JSON.stringify({ access_token: accessToken, refresh_token: refreshToken }));
            } else {
                localStorage.setItem(GITHUB_CB_KEY, JSON.stringify({ error: 'Missing tokens in callback URL.' }));
            }
            // Close the popup — main window poll will fire within 300 ms
            window.close();
            return;
        }

        // ── Main-tab fallback ──────────────────────────────────────
        if (error) {
            navigate('/login?error=' + encodeURIComponent(error), { replace: true });
            return;
        }

        if (accessToken && refreshToken) {
            setUserFromTokens(accessToken, refreshToken).then(() => {
                navigate('/dashboard', { replace: true });
            });
        } else {
            navigate('/login?error=missing_tokens', { replace: true });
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
