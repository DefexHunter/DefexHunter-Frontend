// SignUp.tsx
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import Navbar from '../../components/layout/Navbar';
import { useAuth } from '../../context/AuthContext';
import { AuthBackground } from '../Login/AuthBackground';
import '../Login/AuthForm.css';  // Fixed typo (was AuthForm..css)
import './SignUp.css';

function SignUp() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [isGitHubLoading, setIsGitHubLoading] = useState(false);
    const { signup, loginWithGitHub } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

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
            <div className="login-wrapper enhanced-signup-layout">
                {/* LEFT PANEL */}
                <div className="marketing-panel">
                    <div className="enterprise-badge animate-fade-in">ENTERPRISE AI RISK PLATFORM</div>
                    <h1 className="main-heading animate-slide-up">Secure the future of your code architecture</h1>
                    <p className="main-description animate-slide-up-delay">
                        Predict vulnerabilities, analyze repositories, and catch defects before they reach production.
                    </p>

                    <div className="feature-cards-grid">
                        <FeatureCard
                            icon={<DefectIcon />}
                            title="Defect Prediction"
                            desc="Real-time risk scoring for every commit and module."
                            order={1}
                        />
                        <FeatureCard
                            icon={<FuzzyIcon />}
                            title="Fuzzy Risk Assessment"
                            desc="Deep‑scan across 50+ languages and frameworks with intelligent thresholds."
                            order={2}
                        />
                        <FeatureCard
                            icon={<CodebaseIcon />}
                            title="Codebase Analysis"
                            desc="Deep‑scan syntax and semantic trees with the Sentinel engine."
                            order={3}
                        />
                        <FeatureCard
                            icon={<EnterpriseIcon />}
                            title="Enterprise Visibility"
                            desc="Gain clarity on security, compliance, and quality in one dashboard."
                            order={4}
                        />
                    </div>

                    <div className="chart-section animate-slide-up-delay-2">
                        <div className="chart-header">
                            <h3>DEFECT TREND · 12 SPRINTS</h3>
                            <span className="trend-reduction-badge">↓ 68% reduction</span>
                        </div>
                        <div className="bar-chart-with-yaxis">
                            <div className="y-axis-labels">
                                <span>100</span>
                                <span>50</span>
                                <span>0</span>
                            </div>
                            <div className="bar-chart-container">
                                <GrowingBarChart />
                                <div className="x-axis-labels">
                                    {[1,2,3,4,5,6,7,8,9,10,11,12].map(i => <span key={i}>{i}</span>)}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="metrics-rings-row animate-slide-up-delay-3">
                        <AnimatedRing label="COVERAGE" percentage={82} color="#534AB7" />
                        <AnimatedRing label="QUALITY"  percentage={94} color="#1D9E75" />
                        <AnimatedRiskMeter />
                    </div>

                    <div className="sentinel-footer animate-fade-in-up">
                        <span className="pulse-dot">●</span>
                        <span>SENTINEL ACTIVE</span>
                        <span>|</span>
                        <span>UPTIME 99.999%</span>
                        <span>|</span>
                        <span>GLOBAL_CLUSTER_01</span>
                        <span>|</span>
                        <span>SCANNING 2,847 FILES</span>
                    </div>
                </div>

                {/* RIGHT PANEL */}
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
                            <span className="field-hint">Min 8 chars · uppercase · lowercase · digit · special (%#$...)</span>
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

// ---------- SVG Icons ----------
const DefectIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>
    </svg>
);

const FuzzyIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M21 12a9 9 0 0 1-9 9m9-9a9 9 0 0 0-9-9m9 9h-4m-7 9A9 9 0 0 1 3 12m9 9v-4M3 12a9 9 0 0 1 9-9m-9 9h4m7-9a9 9 0 0 1 9 9"/>
        <circle cx="12" cy="12" r="3"/>
    </svg>
);

const CodebaseIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
        <polyline points="14 2 14 8 20 8"/>
        <line x1="16" y1="13" x2="8" y2="13"/>
        <line x1="16" y1="17" x2="8" y2="17"/>
        <polyline points="10 9 9 9 8 9"/>
    </svg>
);

const EnterpriseIcon = () => (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
        <rect x="2" y="7" width="20" height="14" rx="2" ry="2"/>
        <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
    </svg>
);

// ---------- Feature Card with intersection-observer entrance ----------
interface FeatureCardProps {
    icon: React.ReactNode;
    title: string;
    desc: string;
    order: number;
}

const FeatureCard = ({ icon, title, desc, order }: FeatureCardProps) => {
    const ref = useRef<HTMLDivElement>(null);
    const [visible, setVisible] = useState(false);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setTimeout(() => setVisible(true), order * 80);
                    observer.unobserve(el);
                }
            },
            { threshold: 0.15 }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [order]);

    return (
        <div
            ref={ref}
            className={`feature-card animate-card${visible ? ' card-visible' : ''}`}
            style={{ '--order': order } as React.CSSProperties}
        >
            <div className="feature-icon">{icon}</div>
            <div className="feature-content">
                <strong>{title}</strong>
                <p>{desc}</p>
            </div>
            <div className="card-glow-line"></div>
        </div>
    );
};

// ---------- Animated Bar Chart (unchanged) ----------
interface TooltipState {
    visible: boolean;
    x: number;
    label: string;
}

const GrowingBarChart = () => {
    const targetData = [65, 59, 54, 48, 42, 39, 33, 28, 26, 21, 18, 12];
    const maxDefect = 100;
    const [heights, setHeights] = useState<number[]>(new Array(12).fill(0));
    const [tooltip, setTooltip] = useState<TooltipState>({ visible: false, x: 0, label: '' });
    const containerRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const container = containerRef.current;
        if (!container) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    targetData.forEach((val, i) => {
                        setTimeout(() => {
                            setHeights(prev => {
                                const next = [...prev];
                                next[i] = val;
                                return next;
                            });
                        }, i * 60);
                    });
                    observer.unobserve(container);
                }
            },
            { threshold: 0.2 }
        );
        observer.observe(container);
        return () => observer.disconnect();
    }, []);

    const handleMouseEnter = (idx: number, e: React.MouseEvent<HTMLDivElement>) => {
        const rect = containerRef.current?.getBoundingClientRect();
        const barRect = (e.currentTarget as HTMLElement).getBoundingClientRect();
        const x = barRect.left - (rect?.left ?? 0) + barRect.width / 2;
        setTooltip({ visible: true, x, label: `Sprint ${idx + 1}: ${targetData[idx]} defects` });
    };

    const handleMouseLeave = () => setTooltip(t => ({ ...t, visible: false }));

    return (
        <div className="bar-chart-bars" ref={containerRef} style={{ position: 'relative' }}>
            {tooltip.visible && (
                <div className="bar-tooltip" style={{ left: tooltip.x, transform: 'translateX(-50%)' }}>
                    {tooltip.label}
                </div>
            )}
            {targetData.map((val, idx) => {
                const percent = (heights[idx] / maxDefect) * 100;
                const isImprovement = idx >= 8;
                return (
                    <div key={idx} className="bar-wrapper">
                        <div
                            className={`bar ${isImprovement ? 'bar-teal' : 'bar-purple'}`}
                            style={{ height: `${percent}%` }}
                            onMouseEnter={(e) => handleMouseEnter(idx, e)}
                            onMouseLeave={handleMouseLeave}
                        >
                            <span className="bar-value">{heights[idx]}</span>
                        </div>
                    </div>
                );
            })}
        </div>
    );
};

// ---------- Animated Ring (unchanged) ----------
interface RingProps {
    label: string;
    percentage: number;
    color: string;
}

const AnimatedRing = ({ label, percentage, color }: RingProps) => {
    const [currentPercent, setCurrentPercent] = useState(0);
    const ref = useRef<HTMLDivElement>(null);
    const size = 80;
    const strokeWidth = 6;
    const radius = (size - strokeWidth) / 2;
    const circumference = radius * 2 * Math.PI;

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    let frame = 0;
                    const totalFrames = 60;
                    const tick = () => {
                        frame++;
                        const eased = 1 - Math.pow(1 - frame / totalFrames, 3);
                        setCurrentPercent(Math.round(eased * percentage));
                        if (frame < totalFrames) requestAnimationFrame(tick);
                        else setCurrentPercent(percentage);
                    };
                    requestAnimationFrame(tick);
                    observer.unobserve(el);
                }
            },
            { threshold: 0.3 }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, [percentage]);

    const strokeDashoffset = circumference - (currentPercent / 100) * circumference;

    return (
        <div className="ring-card" ref={ref}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
                <circle cx={size/2} cy={size/2} r={radius} fill="none" stroke="var(--ring-bg)" strokeWidth={strokeWidth} />
                <circle cx={size/2} cy={size/2} r={radius} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeDasharray={circumference} strokeDashoffset={strokeDashoffset} style={{ transition: 'stroke-dashoffset 0.016s linear' }} transform={`rotate(-90 ${size/2} ${size/2})`} />
                <text x="50%" y="50%" textAnchor="middle" dy=".3em" className="ring-percent">{currentPercent}%</text>
            </svg>
            <div className="ring-label">{label}</div>
        </div>
    );
};

// ---------- Animated Risk Meter (unchanged) ----------
const AnimatedRiskMeter = () => {
    const [fillWidth, setFillWidth] = useState(0);
    const riskScore = 28;
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const observer = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) {
                    setTimeout(() => setFillWidth(riskScore), 200);
                    observer.unobserve(el);
                }
            },
            { threshold: 0.3 }
        );
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    return (
        <div className="risk-meter" ref={ref}>
            <div className="risk-header">
                <span className="risk-label">Risk Profile</span>
                <div className="risk-tags">
                    <span className="tag low">low</span>
                    <span className="tag high">high</span>
                </div>
            </div>
            <div className="meter-bar">
                <div className="meter-fill" style={{ width: `${fillWidth}%` }} />
            </div>
            <div className="risk-stats">
                <span>Current risk index</span>
                <strong>{riskScore}%</strong>
            </div>
        </div>
    );
};

export default SignUp;