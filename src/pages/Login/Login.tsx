// Login.tsx
import { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link, useSearchParams } from 'react-router-dom';
import Navbar from '../../components/layout/Navbar';
import { useAuth } from '../../context/AuthContext';
import { AuthBackground } from './AuthBackground';
import './AuthForm.css';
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

    const from = (location.state as { from?: { pathname: string } })?.from?.pathname ?? '/dashboard';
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
            <div className="login-wrapper login-unique-layout">
                {/* LEFT PANEL - Unique for login (different from signup) */}
                <div className="login-marketing-panel">
                    <div className="welcome-badge animate-fade-in">WELCOME BACK</div>
                    <h1 className="main-heading animate-slide-up">Your security command center</h1>
                    <p className="main-description animate-slide-up-delay">
                        Monitor real-time vulnerability trends, track remediation progress, and get actionable insights.
                    </p>

                    {/* Feature cards with SVG icons (replaced emojis) */}
                    <div className="feature-cards-grid unique-features">
                        <div className="feature-card unique-card animate-card">
                            <div className="feature-icon"><LiveFeedIcon /></div>
                            <div className="feature-content">
                                <strong>Live Threat Feed</strong>
                                <p>Real-time alerts on new CVEs affecting your stack.</p>
                            </div>
                        </div>
                        <div className="feature-card unique-card animate-card">
                            <div className="feature-icon"><TrendsIcon /></div>
                            <div className="feature-content">
                                <strong>Remediation Trends</strong>
                                <p>Track fix rates and mean time to resolve (MTTR).</p>
                            </div>
                        </div>
                        <div className="feature-card unique-card animate-card">
                            <div className="feature-icon"><ComplianceIcon /></div>
                            <div className="feature-content">
                                <strong>Compliance Dashboard</strong>
                                <p>PCI, SOC2, HIPAA readiness at a glance.</p>
                            </div>
                        </div>
                        <div className="feature-card unique-card animate-card">
                            <div className="feature-icon"><AlertsIcon /></div>
                            <div className="feature-content">
                                <strong>Custom Alerts</strong>
                                <p>Slack, Teams, or email integrations.</p>
                            </div>
                        </div>
                    </div>

                    {/* Chart: Resolved vs Open (data source comment added) */}
                    <div className="chart-section animate-slide-up-delay-2">
                        <div className="chart-header">
                            <h3>RESOLVED VS OPEN — LAST 12 WEEKS</h3>
                            <span className="trend-badge positive">↓ 23% open issues</span>
                        </div>
                        <div className="custom-chart">
                            <div className="y-axis-labels">
                                <span>80</span>
                                <span>40</span>
                                <span>0</span>
                            </div>
                            <div className="double-bar-chart">
                                <ResolvedOpenChart />
                            </div>
                            <div className="x-axis-labels">
                                {['W1','W2','W3','W4','W5','W6','W7','W8','W9','W10','W11','W12'].map(l => <span key={l}>{l}</span>)}
                            </div>
                        </div>
                    </div>

                    <div className="metrics-row-unique animate-slide-up-delay-3">
                        <MetricCard label="SCAN COVERAGE" value="94%" subtext="of critical paths" color="#10b981" />
                        <MetricCard label="FALSE POSITIVE RATE" value="3.2%" subtext="industry low" color="#f59e0b" />
                        <UniqueRiskMeter />
                    </div>

                    <div className="login-footer-stats animate-fade-in-up">
                        <span className="stat-item">🟢 SYSTEM HEALTH: 99.99%</span>
                        <span className="stat-item">📊 ACTIVE SCANS: 2,847</span>
                        <span className="stat-item">⚡ LAST SCAN: 12s ago</span>
                    </div>
                </div>

                {/* RIGHT PANEL - original login form (untouched) */}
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

// ---------- SVG Icons for Login Page ----------
const LiveFeedIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M22 12A10 10 0 0 0 12 2v0a10 10 0 0 0-10 10"/>
        <path d="M22 12a10 10 0 0 1-10 10v0a10 10 0 0 1-10-10"/>
        <circle cx="12" cy="12" r="3"/>
    </svg>
);

const TrendsIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
    </svg>
);

const ComplianceIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
        <polyline points="22 4 12 14.01 9 11.01"/>
    </svg>
);

const AlertsIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
        <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
    </svg>
);

// ---------- Component: Resolved vs Open (with data source TODO) ----------
const ResolvedOpenChart = () => {
    // TODO: Replace static demo data with real API call to /api/metrics/resolved-open
    // Expected payload: { weeks: string[], resolved: number[], open: number[] }
    const openData = [48, 45, 42, 38, 35, 32, 30, 28, 26, 24, 22, 20];
    const resolvedData = [35, 38, 40, 43, 46, 48, 50, 52, 54, 55, 57, 58];
    const maxValue = 80;
    const [openHeights, setOpenHeights] = useState<number[]>(new Array(12).fill(0));
    const [resolvedHeights, setResolvedHeights] = useState<number[]>(new Array(12).fill(0));

    useEffect(() => {
        const timer = setTimeout(() => {
            setOpenHeights([...openData]);
            setResolvedHeights([...resolvedData]);
        }, 200);
        return () => clearTimeout(timer);
    }, []);

    return (
        <div className="double-bar-container">
            {openData.map((_, idx) => (
                <div key={idx} className="double-bar-group">
                    <div className="bar-resolved" style={{ height: `${(resolvedHeights[idx] / maxValue) * 100}%` }}>
                        <span className="bar-value">{resolvedHeights[idx]}</span>
                    </div>
                    <div className="bar-open" style={{ height: `${(openHeights[idx] / maxValue) * 100}%` }}>
                        <span className="bar-value">{openHeights[idx]}</span>
                    </div>
                </div>
            ))}
        </div>
    );
};

// ---------- Metric Card (replaces ring) ----------
interface MetricCardProps {
    label: string;
    value: string;
    subtext: string;
    color: string;
}
const MetricCard = ({ label, value, subtext, color }: MetricCardProps) => {
    const [displayValue, setDisplayValue] = useState('0');
    const targetValue = value.replace('%', '');
    useEffect(() => {
        let current = 0;
        const target = parseInt(targetValue);
        const duration = 1000;
        const steps = 40;
        const increment = target / steps;
        let step = 0;
        const interval = setInterval(() => {
            step++;
            current = Math.min(Math.floor(increment * step), target);
            setDisplayValue(current + (value.includes('%') ? '%' : ''));
            if (step >= steps) {
                setDisplayValue(value);
                clearInterval(interval);
            }
        }, duration / steps);
        return () => clearInterval(interval);
    }, [targetValue, value]);
    return (
        <div className="metric-card" style={{ borderTopColor: color }}>
            <div className="metric-value">{displayValue}</div>
            <div className="metric-label">{label}</div>
            <div className="metric-subtext">{subtext}</div>
        </div>
    );
};

// ---------- Unique Risk Meter ----------
const UniqueRiskMeter = () => {
    const [fillWidth, setFillWidth] = useState(0);
    const riskScore = 18;

    useEffect(() => {
        const timer = setTimeout(() => setFillWidth(riskScore), 400);
        return () => clearTimeout(timer);
    }, []);

    return (
        <div className="unique-risk-meter">
            <div className="risk-header">
                <span className="risk-label">Current Risk Index</span>
                <span className="risk-score">{riskScore}%</span>
            </div>
            <div className="meter-bar unique-meter">
                <div className="meter-fill unique-fill" style={{ width: `${fillWidth}%` }} />
            </div>
            <div className="risk-levels">
                <span>Low</span>
                <span>Moderate</span>
                <span>High</span>
            </div>
        </div>
    );
};

export default Login;