import { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import Navbar from '../../components/layout/Navbar';
import { useAuth } from '../../context/AuthContext';
import { AuthBackground } from '../Login/ِAuthBackground';
import '../Login/Login.css';

function SignUp() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isGitHubLoading, setIsGitHubLoading] = useState(false);
    const { signup, loginWithGitHub } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    // Where to go after signup — defaults to /dashboard
    const from = (location.state as { from?: { pathname: string } })?.from?.pathname ?? '/dashboard';

    const handleSignUp = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setIsSubmitting(true);
        try {
            await signup(username, password);
            void navigate(from, { replace: true });
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Sign up failed.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleGitHubSignUp = async () => {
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
                    <span className="panel-badge">Start hunting defects</span>
                    <h1>Launch your secure development workflow</h1>
                    <p>Use DefexHunter to identify code risks, reduce false positives, and build more resilient software faster.</p>

                    <div className="feature-grid">
                        <div className="feature-card">
                            <strong>AI Defect Prediction</strong>
                            <p>Predict structural weaknesses across your repositories.</p>
                        </div>
                        <div className="feature-card">
                            <strong>Fuzzy Risk Assessment</strong>
                            <p>Visualize high-risk nodes and dependency failure points.</p>
                        </div>
                        <div className="feature-card">
                            <strong>Static Code Analysis</strong>
                            <p>Deep-scan syntax and semantic trees with the Sentinel engine.</p>
                        </div>
                        <div className="feature-card">
                            <strong>Enterprise visibility</strong>
                            <p>Get clarity on security, compliance, and code quality in one place.</p>
                        </div>
                    </div>
                </section>

                <div className="login-card auth-card">
                    <div className="login-header">
                        <h1 className="login-title">Create Account</h1>
                        <p className="login-subtitle">Start monitoring your assets today</p>
                    </div>

                    {error && <div className="auth-error">{error}</div>}

                    <form className="login-form" onSubmit={(e) => { void handleSignUp(e); }}>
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
                            <span className="field-hint">3–64 chars · letters, digits, _ and - only</span>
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
                                autoComplete="new-password"
                            />
                            <span className="field-hint">Min 8 chars · uppercase · lowercase · digit · special (!@#$…)</span>
                        </div>

                        <button type="submit" className="btn-submit" disabled={isSubmitting}>
                            {isSubmitting ? 'Creating account…' : 'Get Started'}
                        </button>
                    </form>

                    <div className="auth-divider">
                        <span>or</span>
                    </div>

                    <button className="btn-github" onClick={() => { void handleGitHubSignUp(); }} disabled={isGitHubLoading}>
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61-.546-1.385-1.335-1.755-1.335-1.755-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
                        </svg>
                        {isGitHubLoading ? 'Signing in with GitHub…' : 'Sign up with GitHub'}
                    </button>

                    <div className="login-footer">
                        Already have an account? <Link to="/login">Sign In</Link>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default SignUp;
