import { useState } from 'react';
import { useNavigate, useLocation, Link, useSearchParams } from 'react-router-dom';
import Navbar from '../../components/layout/Navbar';
import { useAuth } from '../../context/AuthContext';
import { AuthBackground } from './ِAuthBackground';
import './Login.css';

function Login() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isGitHubLoading, setIsGitHubLoading] = useState(false);
    const { login, loginWithGitHub } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();

    // Where to go after login — ProtectedRoute stores the original destination in state
    const from = (location.state as { from?: { pathname: string } })?.from?.pathname ?? '/dashboard';

    // Show error passed from OAuth callback (e.g. ?error=...)
    const oauthError = searchParams.get('error');

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsSubmitting(true);
        try {
            await login(username, password);
            void navigate(from, { replace: true });
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Login failed.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleGitHubLogin = async () => {
        setError('');
        setIsGitHubLoading(true);
        try {
            await loginWithGitHub();
            void navigate(from, { replace: true });
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'GitHub sign-in failed.');
        } finally {
            setIsGitHubLoading(false);
        }
    };

    return (
        <div className="page-container">
            <div className="auth-background-wrapper">
                <AuthBackground />
            </div>
            <Navbar />
            <div className="login-wrapper">
                <section className="auth-panel">
                    <span className="panel-badge">Enterprise AI risk platform</span>
                    <h1>Secure the future of your code architecture</h1>
                    <p>Predict vulnerabilities, analyze repositories, and catch defects before they reach production.</p>

                    <div className="feature-grid">
                        <div className="feature-card">
                            <strong>Defect Prediction</strong>
                            <p>Real-time risk scoring for every commit.</p>
                        </div>
                        <div className="feature-card">
                            <strong>Repository Analysis</strong>
                            <p>Deep scan across 50+ languages and frameworks.</p>
                        </div>
                        <div className="feature-card">
                            <strong>Risk Assessment</strong>
                            <p>Quantifiable security health metrics for teams.</p>
                        </div>
                        <div className="feature-card">
                            <strong>AI Insights</strong>
                            <p>Actionable mitigation guidance inside every report.</p>
                        </div>
                    </div>
                </section>

                <div className="login-card auth-card">
                    <div className="login-header">
                        <h1 className="login-title">Welcome Back</h1>
                        <p className="login-subtitle">Sign in to your DefexHunter dashboard</p>
                    </div>

                    {(error || oauthError) && (
                        <div className="auth-error">
                            {error || decodeURIComponent(oauthError ?? '')}
                        </div>
                    )}

                    <form className="login-form" onSubmit={(e) => { void handleLogin(e); }}>
                        <div className="form-group">
                            <label htmlFor="username">Username</label>
                            <input
                                type="text"
                                id="username"
                                placeholder="your_username"
                                value={username}
                                onChange={(e) => setUsername(e.target.value)}
                                required
                                autoComplete="username"
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="password">Password</label>
                            <input
                                type="password"
                                id="password"
                                placeholder="••••••••"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                autoComplete="current-password"
                            />
                        </div>

                        <button type="submit" className="btn-submit" disabled={isSubmitting}>
                            {isSubmitting ? 'Signing in…' : 'Sign In'}
                        </button>
                    </form>

                    <div className="auth-divider">
                        <span>or</span>
                    </div>

                    <button className="btn-github" onClick={() => { void handleGitHubLogin(); }} disabled={isGitHubLoading}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.385-1.335-1.755-1.335-1.755-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                        </svg>
                        {isGitHubLoading ? 'Signing in with GitHub…' : 'Sign in with GitHub'}
                    </button>

                    <div className="login-footer">
                        Don't have an account? <Link to="/signup">Sign up</Link>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Login;
