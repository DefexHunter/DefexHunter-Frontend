// Login.tsx
import { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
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
    const [oauthStage, setOauthStage] = useState<'connecting' | 'connected' | 'fetching' | 'redirecting' | null>(null);
    const isGitHubLoading = oauthStage !== null;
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
        setOauthStage('connecting');
        try {
            await loginWithGitHub();
            
            // Popup closed and tokens are ready. Stage: Connected
            setOauthStage('connected');
            await new Promise((resolve) => setTimeout(resolve, 800));
            
            // Stage: Fetching profile/repositories
            setOauthStage('fetching');
            await new Promise((resolve) => setTimeout(resolve, 1000));
            
            // Stage: Redirecting
            setOauthStage('redirecting');
            await new Promise((resolve) => setTimeout(resolve, 800));

            void navigate(from, { replace: true });
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'GitHub sign-in failed.');
        } finally {
            setOauthStage(null);
        }
    };

    return (
        <div className="page-container auth-page">
            <div className="auth-background-wrapper">
                <AuthBackground />
            </div>
            <Navbar />
            <div className="login-wrapper login-unique-layout">
                {/* LEFT PANEL - Unique for login (different from signup) */}
                <motion.div 
                    className="login-marketing-panel"
                    initial={{ opacity: 0, x: -50 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.6, ease: "easeOut" }}
                >
                    <motion.div 
                        className="welcome-badge"
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: 0.2 }}
                    >
                        WELCOME BACK
                    </motion.div>
                    <motion.h1 
                        className="main-heading"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.3 }}
                    >
                        Enterprise Contextual Risk Intelligence
                    </motion.h1>
                    <motion.p 
                        className="main-description"
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.4 }}
                    >
                        Connect repositories to extract metric, detect design flaw and predict risk levels for files and modules
                    </motion.p>


                    {/* Feature cards with cascading animation */}
                    <motion.div 
                        className="feature-cards-grid unique-features"
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 0.5 }}
                    >
                        <LoginFeatureCard
                            icon={<LiveFeedIcon />}
                            title="Fuzzy Risk Engine"
                            desc="Evaluate overall project risk utilizing context-aware fuzzy logic algorithms."
                            order={1}
                        />
                        <LoginFeatureCard
                            icon={<ComplianceIcon />}
                            title="Requirements LLM"
                            desc="Parse project documents to flag ambiguities and missing constraints."
                            order={2}
                        />
                        <LoginFeatureCard
                            icon={<TrendsIcon />}
                            title="ML Defect Prediction"
                            desc="Leverage machine learning to pinpoint high-risk files before deployment."
                            order={3}
                        />
                        <LoginFeatureCard
                            icon={<AlertsIcon />}
                            title="Deep Static Analysis"
                            desc="Perform codebase SCA to identify code smells and vulnerabilities."
                            order={4}
                        />
                    </motion.div>


                    <motion.div 
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.8 }}
                    >
                        <PipelineVisualization />
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.9 }}
                    >
                        <AnimatedRequirementsScanner />
                    </motion.div>

                </motion.div>

                {/* RIGHT PANEL - original login form (untouched) */}
                <motion.div 
                    className="auth-card-wrapper"
                    initial={{ opacity: 0, x: 50 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.6, ease: "easeOut", delay: 0.2 }}
                >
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

// ---------- SVG Icons for Login Page ----------
const LiveFeedIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1D9E75" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 12A10 10 0 0 0 12 2v0a10 10 0 0 0-10 10"/>
        <path d="M22 12a10 10 0 0 1-10 10v0a10 10 0 0 1-10-10"/>
        <circle cx="12" cy="12" r="3"/>
    </svg>
);

const TrendsIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#534AB7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
    </svg>
);

const ComplianceIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#1D9E75" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/>
        <polyline points="22 4 12 14.01 9 11.01"/>
    </svg>
);

const AlertsIcon = () => (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#534AB7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/>
        <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
    </svg>
);


const BrainIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M9.5 2A2.5 2.5 0 0 1 12 4.5v15a2.5 2.5 0 0 1-4.96.44 2.5 2.5 0 0 1-2.96-3.08 3 3 0 0 1-.34-5.58 2.5 2.5 0 0 1 1.32-4.24 2.5 2.5 0 0 1 1.98-3A2.5 2.5 0 0 1 9.5 2Z"/>
        <path d="M14.5 2A2.5 2.5 0 0 0 12 4.5v15a2.5 2.5 0 0 0 4.96.44 2.5 2.5 0 0 0 2.96-3.08 3 3 0 0 0 .34-5.58 2.5 2.5 0 0 0-1.32-4.24 2.5 2.5 0 0 0-1.98-3A2.5 2.5 0 0 0 14.5 2Z"/>
    </svg>
);

const ShieldIcon = () => (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>
    </svg>
);

// ---------- Feature Card with intersection-observer entrance ----------
interface FeatureCardProps {
    icon: React.ReactNode;
    title: string;
    desc: string;
    order: number;
}

const LoginFeatureCard = ({ icon, title, desc, order }: FeatureCardProps) => {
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
        <motion.div
            ref={ref}
            className={`feature-card unique-card${visible ? ' card-visible' : ''}`}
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

// ---------- Pipeline Visualization ----------
const PipelineVisualization = () => {
    return (
        <div className="pipeline-viz-container complex-flow">
            {/* Left Column: Parallel tasks */}
            <div className="pipeline-col-parallel">
                <div className="pipeline-node horizontal">
                    <div className="node-icon"><BrainIcon /></div>
                    <span>Metrics & ML</span>
                </div>
                <div className="pipeline-node horizontal">
                    <div className="node-icon"><ShieldIcon /></div>
                    <span>Deep SCA</span>
                </div>
            </div>

            {/* Middle Column: SVG Connecting Lines */}
            <div className="pipeline-col-lines">
                <svg viewBox="0 0 100 100" preserveAspectRatio="none">
                    <defs>
                        <mask id="sweepMask">
                            <rect x="0" y="0" width="100" height="100" fill="url(#maskGrad)" />
                        </mask>
                        <linearGradient id="maskGrad" x1="-1" y1="0" x2="0" y2="0">
                            <stop offset="0%" stopColor="black" />
                            <stop offset="50%" stopColor="white" />
                            <stop offset="100%" stopColor="black" />
                            <animate attributeName="x1" from="-1" to="1" dur="2.5s" repeatCount="indefinite" />
                            <animate attributeName="x2" from="0" to="2" dur="2.5s" repeatCount="indefinite" />
                        </linearGradient>
                    </defs>

                    <path d="M 0,24 C 50,24 50,50 100,50" className="static-line" />
                    <path d="M 0,76 C 50,76 50,50 100,50" className="static-line" />
                    
                    <g mask="url(#sweepMask)">
                        <path d="M 0,24 C 50,24 50,50 100,50" className="glowing-line" />
                        <path d="M 0,76 C 50,76 50,50 100,50" className="glowing-line" />
                    </g>
                </svg>
            </div>

            {/* Right Column: Fuzzy Engine */}
            <div className="pipeline-col-end">
                <div className="pipeline-node highlight">
                    <div className="node-icon">
                        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M22 12A10 10 0 0 0 12 2v0a10 10 0 0 0-10 10"/>
                            <path d="M22 12a10 10 0 0 1-10 10v0a10 10 0 0 1-10-10"/>
                            <circle cx="12" cy="12" r="3"/>
                        </svg>
                    </div>
                    <span>Fuzzy Engine</span>
                </div>
            </div>
        </div>
    )
};

const scannerLines = [
    "> Initializing Requirements LLM Engine...",
    "> Extracting textual requirements from document file...",
    "> [EXTRACT] 24 requirements successfully parsed.",
    "> Scanning for ambiguity...",
    "  - Found 4 ambiguous statements",
    "> Checking logical inconsistencies...",
    "  - Found 1 conflicting requirement",
    "> Validating completeness against architecture...",
    "  - Missing acceptance criteria in 2 items",
    "> [SUCCESS] Analysis complete. Generating review report."
];

// ---------- Animated Requirements Scanner ----------
const AnimatedRequirementsScanner = () => {
    const [visibleLines, setVisibleLines] = useState<string[]>([]);
    
    useEffect(() => {
        let currentLine = 0;
        const interval = setInterval(() => {
            if (currentLine < scannerLines.length) {
                const lineToAdd = scannerLines[currentLine];
                if (lineToAdd) {
                    setVisibleLines(prev => [...prev, lineToAdd]);
                }
                currentLine++;
            } else {
                clearInterval(interval);
            }
        }, 600);
        return () => clearInterval(interval);
    }, []);

    const getLineStyle = (line: string) => {
        if (!line) return '';
        if (line.includes('Found 4') || line.includes('Missing acceptance')) return 'text-purple';
        if (line.includes('Found 1 conflicting')) return 'text-red';
        if (line.includes('[SUCCESS]')) return 'text-green';
        if (line.startsWith('  -')) return 'text-muted';
        return '';
    };

    return (
        <div className="req-scanner-wrapper">
            <div className="req-scanner-header">
                <div className="mac-dots">
                    <span className="dot red"></span>
                    <span className="dot purple"></span>
                    <span className="dot green"></span>
                </div>
                <span className="req-scanner-title">defex-hunter ~ requirements-validator</span>
            </div>
            <div className="req-scanner-body">
                {visibleLines.map((line, idx) => (
                    <div key={idx} className={`req-scanner-line ${getLineStyle(line)}`}>
                        {line}
                    </div>
                ))}
                {visibleLines.length < scannerLines.length && (
                    <div className="req-scanner-cursor" />
                )}
            </div>
        </div>
    );
};

export default Login;