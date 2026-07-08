// SignUp.tsx
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import Navbar from '../../components/layout/Navbar';
import { useAuth } from '../../context/AuthContext';
import { AuthBackground } from '../Login/AuthBackground';
import { getPasswordValidationMessage, getUsernameValidationMessage } from '../../utils/accountValidation';
import '../Login/AuthForm.css';  // Fixed typo (was AuthForm..css)
import './SignUp.css';

function SignUp() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [usernameTouched, setUsernameTouched] = useState(false);
    const [passwordTouched, setPasswordTouched] = useState(false);
    const [error, setError] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [oauthStage, setOauthStage] = useState<'connecting' | 'connected' | 'fetching' | 'redirecting' | null>(null);
    const isGitHubLoading = oauthStage !== null;
    const { signup, loginWithGitHub } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const from = (location.state as { from?: { pathname: string } })?.from?.pathname ?? '/dashboard';
    const usernameValidationMessage = getUsernameValidationMessage(username);
    const passwordValidationMessage = getPasswordValidationMessage(password);
    const canSubmit = !usernameValidationMessage && !passwordValidationMessage && !isSubmitting;

    const handleSignUp = async (e: React.FormEvent) => {
        e.preventDefault();
        setUsernameTouched(true);
        setPasswordTouched(true);
        if (usernameValidationMessage || passwordValidationMessage) return;
        setError('');
        setIsSubmitting(true);
        try {
            await signup(username.trim(), password);
            void navigate(from, { replace: true });
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Sign up failed.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleGitHubSignUp = () => {
        setError('');
        setOauthStage('connecting');
        try {
            void loginWithGitHub();
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'GitHub sign-in failed.');
            setOauthStage(null);
        }
    };



    return (
        <div className="page-container auth-page">
            <div className="auth-background-wrapper">
                <AuthBackground />
            </div>
            <Navbar />
            <div className="login-wrapper enhanced-signup-layout">
                {/* LEFT PANEL */}
                <motion.div 
                    className="marketing-panel"
                    initial={{ opacity: 0, x: -50 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                >
                    <motion.div 
                        className="enterprise-badge"
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.2 }}
                    >
                        ENTERPRISE AI RISK PLATFORM
                    </motion.div>
                    <motion.h1 
                        className="main-heading"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                    >
                        Identify defects before they reach production
                    </motion.h1>
                    <motion.p 
                        className="main-description"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.4 }}
                    >
                        Leverage ML defect prediction, static analysis, and fuzzy logic to hunt down issues in your codebase and designs.
                    </motion.p>

                    <motion.div 
                        className="feature-cards-grid"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.5 }}
                    >
                        <FeatureCard
                            icon={<DefectIcon />}
                            title="Codebase Analysis"
                            desc="Run metrics extraction and deep SCA scans on public repositories."
                            order={1}
                        />
                        <FeatureCard
                            icon={<FuzzyIcon />}
                            title="ML Predictions"
                            desc="Identify defective files automatically using trained machine learning models."
                            order={2}
                        />
                        <FeatureCard
                            icon={<CodebaseIcon />}
                            title="Fuzzy Risk Assessment"
                            desc="Generate comprehensive risk profiles based on fuzzy logic metrics."
                            order={3}
                        />
                        <FeatureCard
                            icon={<EnterpriseIcon />}
                            title="Diagram & Text Validators"
                            desc="Analyze architectural diagrams and textual requirements effortlessly."
                            order={4}
                        />
                    </motion.div>

                    <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.7 }}
                    >
                        <TerminalScanner />
                    </motion.div>

                    <motion.div 
                        className="signup-metrics-stack"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.8 }}
                    >
                        <AnalysisBadges />
                        <AnimatedRiskMeter />
                    </motion.div>


                </motion.div>

                {/* RIGHT PANEL */}
                <motion.div 
                    className="auth-card-wrapper"
                    initial={{ opacity: 0, x: 50 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.6, ease: "easeOut", delay: 0.2 }}
                >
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
                                onChange={(e) => {
                                    setUsername(e.target.value);
                                    setUsernameTouched(true);
                                    setError('');
                                }}
                                onBlur={() => setUsernameTouched(true)}
                                required
                                autoComplete="username"
                                aria-invalid={Boolean(usernameTouched && usernameValidationMessage)}
                                aria-describedby="signup-username-warning"
                            />
                            {usernameTouched && usernameValidationMessage ? (
                                <span id="signup-username-warning" className="field-warning" role="alert">{usernameValidationMessage}</span>
                            ) : (
                                <span id="signup-username-warning" className="field-hint">3–64 chars · letters, digits, _ and - only</span>
                            )}
                        </div>

                        <div className="form-group">
                            <label htmlFor="password">Password</label>
                            <input
                                type="password"
                                id="password"
                                placeholder="••••••••"
                                value={password}
                                onChange={(e) => {
                                    setPassword(e.target.value);
                                    setPasswordTouched(true);
                                    setError('');
                                }}
                                onBlur={() => setPasswordTouched(true)}
                                required
                                autoComplete="new-password"
                                aria-invalid={Boolean(passwordTouched && passwordValidationMessage)}
                                aria-describedby="signup-password-warning"
                            />
                            {passwordTouched && passwordValidationMessage ? (
                                <span id="signup-password-warning" className="field-warning" role="alert">{passwordValidationMessage}</span>
                            ) : (
                                <span id="signup-password-warning" className="field-hint">Min 8 chars · uppercase · lowercase · digit · special (%#$...)</span>
                            )}
                        </div>

                        <button type="submit" className="btn-submit" disabled={!canSubmit}>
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
            </motion.div>
            </div>
            
            {oauthStage && (
                <div className="oauth-loading-overlay">
                    <div className="oauth-loading-container">
                        <div className="oauth-spinner-container">
                            <div className="oauth-spinner-glow"></div>
                            <div className="oauth-spinner-ring"></div>
                            <div className="oauth-spinner-ring-inner"></div>
                        </div>
                        <h2>Secure Authorization</h2>
                        <p style={{ minHeight: '3em', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            {oauthStage === 'connecting' && 'Establishing connection with GitHub…'}
                            {oauthStage === 'connected' && 'GitHub authorization approved ✓'}
                            {oauthStage === 'fetching' && 'Setting up workspace & repositories…'}
                            {oauthStage === 'redirecting' && 'Redirecting to dashboard…'}
                        </p>
                    </div>
                </div>
            )}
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
                if (!entry) return;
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
        <motion.div
            ref={ref}
            className={`feature-card${visible ? ' card-visible' : ''}`}
            whileHover={{ y: -4 }}
            style={{ '--order': order } as React.CSSProperties}
        >
            <div className="feature-icon">{icon}</div>
            <div className="feature-content">
                <strong>{title}</strong>
                <p>{desc}</p>
            </div>
            <div className="card-glow-line"></div>
        </motion.div>
    );
};

// ---------- Animated Terminal Scanner ----------
const TerminalScanner = () => {
    const [lines, setLines] = useState<string[]>([]);
    
    useEffect(() => {
        const sequence = [
            "> Initializing Hunter Engine v2.4...",
            "> Connecting to repository stream...",
            "> [ML_PREDICT] Extracting AST metrics...",
            "> Analyzing 2,847 files for structural defects.",
            "> [SCA] Running deep semantic scan...",
            "> [SUCCESS] 0 critical vulnerabilities found.",
            "> Generating fuzzy risk profile...",
            "> DONE. System ready."
        ];
        
        let i = 0;
        const interval = setInterval(() => {
            if (i < sequence.length) {
                const text = sequence[i];
                if (text) {
                    setLines(prev => [...prev, text]);
                }
                i++;
            } else {
                clearInterval(interval);
            }
        }, 600);
        
        return () => clearInterval(interval);
    }, []);

    return (
        <div className="terminal-scanner">
            <div className="terminal-header">
                <div className="terminal-dots">
                    <span className="tdot red"></span>
                    <span className="tdot yellow"></span>
                    <span className="tdot green"></span>
                </div>
                <span className="terminal-title">defex-hunter ~ scanning</span>
            </div>
            <div className="terminal-body">
                {lines.map((line, idx) => {
                    let colorClass = "text-muted";
                    if (line?.includes('[SUCCESS]') || line?.includes('DONE')) colorClass = "text-green";
                    if (line?.includes('[ML_PREDICT]') || line?.includes('[SCA]')) colorClass = "text-yellow";
                    
                    return (
                        <motion.div 
                            key={idx} 
                            initial={{ opacity: 0, x: -5 }} 
                            animate={{ opacity: 1, x: 0 }}
                            className={`terminal-line ${colorClass}`}
                        >
                            {line}
                        </motion.div>
                    );
                })}
                <motion.div 
                    animate={{ opacity: [1, 0] }} 
                    transition={{ repeat: Infinity, duration: 0.8 }}
                    className="terminal-cursor"
                >_</motion.div>
            </div>
        </div>
    );
};

// ---------- Analysis Badges ----------
const AnalysisBadges = () => (
    <div className="trust-badges-wrapper">
        <div className="trust-badge-card">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1D9E75" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M22 12h-4l-3 9L9 3l-3 9H2"/>
            </svg>
            <div className="trust-content">
                <strong>Fuzzy Risk Engine</strong>
                <span>Context-aware risk levels</span>
            </div>
        </div>
        <div className="trust-badge-card">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#534AB7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>
                <polyline points="14 2 14 8 20 8"/>
                <line x1="16" y1="13" x2="8" y2="13"/>
                <line x1="16" y1="17" x2="8" y2="17"/>
                <polyline points="10 9 9 9 8 9"/>
            </svg>
            <div className="trust-content">
                <strong>Analysis Reports</strong>
                <span>Actionable defect insights</span>
            </div>
        </div>
    </div>
);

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
                if (!entry) return;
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
                <span className="risk-label">Fuzzy Risk Profile</span>
                <div className="risk-tags">
                    <span className="tag low">low</span>
                    <span className="tag high">high</span>
                </div>
            </div>
            <div className="meter-bar">
                <div className="meter-fill" style={{ width: `${fillWidth}%` }} />
            </div>
            <div className="risk-stats">
                <span>Current contextual risk</span>
                <strong>{riskScore}%</strong>
            </div>
        </div>
    );
};



export default SignUp;
