import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { exchangeGitHubCode } from '../../services/authService';

export default function AuthCallback() {
    const [searchParams] = useSearchParams();
    const { setUserFromTokens } = useAuth();
    const navigate = useNavigate();
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const ran = useRef(false);

    useEffect(() => {
        if (ran.current) return;
        ran.current = true;

        const handleAuthExchange = async () => {
            const error = searchParams.get('error');
            if (error) {
                setErrorMsg(decodeURIComponent(error));
                return;
            }

            const connected = searchParams.get('connected');
            if (connected === 'true') {
                void navigate('/profile', { replace: true, state: { success: 'GitHub linked successfully!' } });
                return;
            }

            const code = searchParams.get('code');
            if (code) {
                try {
                    const data = await exchangeGitHubCode(code);
                    const { access_token, refresh_token } = data;
                    
                    await setUserFromTokens(access_token, refresh_token);
                    void navigate('/dashboard', { replace: true });
                } catch (err: unknown) {
                    setErrorMsg(err instanceof Error ? err.message : 'Failed to exchange authentication code.');
                }
                return;
            }

            setErrorMsg('Invalid callback state: missing authorization code.');
        };

        void handleAuthExchange();
    }, [searchParams, setUserFromTokens, navigate]);

    if (errorMsg) {
        return (
            <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '100vh',
                background: 'var(--bg-main)',
                color: 'var(--text-main)',
                fontFamily: 'Inter, sans-serif',
                gap: '1.5rem',
            }}>
                <div style={{
                    background: 'rgba(239, 68, 68, 0.1)',
                    border: '1px solid rgba(239, 68, 68, 0.2)',
                    padding: '2rem',
                    borderRadius: '12px',
                    textAlign: 'center',
                    maxWidth: '400px',
                }}>
                    <h2 style={{ color: '#ef4444', marginTop: 0, marginBottom: '0.75rem' }}>Authentication Failed</h2>
                    <p style={{ color: 'var(--text-muted)', marginBottom: '1.5rem' }}>{errorMsg}</p>
                    <button 
                        onClick={() => { void navigate('/login'); }} 
                        style={{
                            background: '#6366f1',
                            color: '#ffffff',
                            border: 'none',
                            padding: '0.75rem 1.5rem',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontWeight: '600',
                            transition: 'background 0.2s',
                        }}
                        onMouseOver={(e) => (e.currentTarget.style.background = '#4f46e5')}
                        onMouseOut={(e) => (e.currentTarget.style.background = '#6366f1')}
                    >
                        Back to Login
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '100vh',
            background: 'var(--bg-main)',
            color: 'var(--text-muted)',
            fontSize: '1.1rem',
            fontFamily: 'Inter, sans-serif',
        }}>
            <div style={{ textAlign: 'center' }}>
                <h2 style={{ color: 'var(--text-main)', marginBottom: '0.5rem' }}>Completing GitHub Authentication...</h2>
                <p>Please wait while we establish your secure session.</p>
            </div>
        </div>
    );
}

