import { useParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import './Project.css';

function ModuleAnalysis() {
    const { id, module } = useParams();
    const projectId = id ?? 'ecommerce';
    const moduleName = module ?? 'authentication.py';

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                {/* Header */}
                <div className="project-breadcrumb-row">
                    <div className="breadcrumb-box">
                        <div className="repo-icon"></div>
                        <div>
                            <h2 className="breadcrumb-title">Module Analysis</h2>
                            <p className="breadcrumb-repo">{projectId} / {moduleName}</p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button className="btn-outline-sm">Export Report</button>
                    </div>
                </div>

                {/* Module Header */}
                <div className="content-card">
                    <div className="card-header-flex">
                        <div>
                            <h1>{moduleName}</h1>
                            <div className="meta-tags">
                                <span className="tag-item">src/core/auth/authentication.py</span>
                                <span className="tag-item">1,247 lines</span>
                                <span className="tag-item">Last modified 2 hours ago</span>
                            </div>
                        </div>
                        <div className="risk-badge-high" style={{ fontSize: '1rem', padding: '0.75rem 1.5rem' }}>
                            HIGH RISK • 87.3%
                        </div>
                    </div>
                </div>

                {/* Risk Trend */}
                <div className="content-card">
                    <h3>Risk Trend Over Time</h3>
                    <p className="light-text">Defect probability changes across the last 30 commits</p>
                    <div className="chart-placeholder dark-bg" style={{ height: 300 }}>
                        📈 Risk Trend Timeline Graph
                    </div>
                </div>

                {/* Metrics Row */}
                <div className="metrics-grid">
                    <div className="metric-card">
                        <div className="metric-icon blue">⚙️</div>
                        <div className="metric-value">24.5</div>
                        <div className="metric-label">Cyclomatic Complexity</div>
                        <div className="metric-trend positive">↑ 12% increase</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">🔂</div>
                        <div className="metric-value">87</div>
                        <div className="metric-label">Total Commits</div>
                        <div className="metric-trend positive">↑ 5 this week</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">📉</div>
                        <div className="metric-value">32.4%</div>
                        <div className="metric-label">Code Churn Rate</div>
                        <div className="metric-trend positive">↑ 5.2% increase</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">👥</div>
                        <div className="metric-value">5</div>
                        <div className="metric-label">Contributors</div>
                        <div className="metric-trend positive">3 active</div>
                    </div>
                </div>

                {/* Analysis Columns */}
                <div className="charts-grid">
                    {/* Code Smells */}
                    <div className="content-card">
                        <div className="card-header-flex">
                            <h3>Code Smells Detected</h3>
                            <span className="risk-badge-high" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>5 issues</span>
                        </div>

                        <div className="module-item" style={{ marginBottom: '1rem', padding: '1rem', border: '1px solid var(--border)', borderRadius: 8 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                    <div style={{ width: 20, height: 20, background: '#ef4444', borderRadius: 4 }}></div>
                                    <strong>Long Method</strong>
                                </div>
                                <span className="risk-badge-high">Critical</span>
                            </div>
                            <p className="light-text">authenticate_user() has 124 lines - consider refactoring</p>
                        </div>
                        <div className="module-item" style={{ marginBottom: '1rem', padding: '1rem', border: '1px solid var(--border)', borderRadius: 8 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                    <div style={{ width: 20, height: 20, background: '#ef4444', borderRadius: 4 }}></div>
                                    <strong>Complex Conditional</strong>
                                </div>
                                <span className="risk-badge-medium">High</span>
                            </div>
                            <p className="light-text">Nested if statements exceed 5 levels deep</p>
                        </div>
                    </div>

                    {/* Security Vulnerabilities */}
                    <div className="content-card">
                        <div className="card-header-flex">
                            <h3>Security Vulnerabilities</h3>
                            <span className="risk-badge-high" style={{ background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444' }}>5 issues</span>
                        </div>

                        <div className="module-item" style={{ marginBottom: '1rem', padding: '1rem', border: '1px solid var(--border)', borderRadius: 8 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                    <div style={{ width: 20, height: 20, background: '#ef4444', borderRadius: 4 }}></div>
                                    <strong>SQL Injection Risk</strong>
                                </div>
                                <span className="risk-badge-high">Critical</span>
                            </div>
                            <p className="light-text">Unsanitized input in database query at line 87</p>
                        </div>
                        <div className="module-item" style={{ marginBottom: '1rem', padding: '1rem', border: '1px solid var(--border)', borderRadius: 8 }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.5rem' }}>
                                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                                    <div style={{ width: 20, height: 20, background: '#ef4444', borderRadius: 4 }}></div>
                                    <strong>Weak Encryption</strong>
                                </div>
                                <span className="risk-badge-high">Critical</span>
                            </div>
                            <p className="light-text">Using deprecated MD5 hashing algorithm</p>
                        </div>
                    </div>
                </div>

                {/* Recommendations */}
                <div className="content-card">
                    <div className="card-header-flex">
                        <h3>AI-Powered Recommendations</h3>
                        <button className="btn-primary-sm">6 suggestions</button>
                    </div>

                    <div style={{ background: '#0a0a0a', padding: '1rem', borderRadius: 8, marginBottom: '0.5rem', border: '1px solid #333', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                            <div style={{ width: 24, height: 24, background: '#3b82f6', borderRadius: 4 }}></div>
                            <div>
                                <div style={{ color: '#fff', fontWeight: 600 }}>Refactor Long Method</div>
                                <div style={{ color: '#888', fontSize: '0.9rem' }}>Break down authenticate_user() into smaller, testable functions (max 50 lines each)</div>
                            </div>
                        </div>
                        <span className="risk-badge-low" style={{ background: '#fff', color: '#000' }}>High</span>
                    </div>

                    <div style={{ background: '#0a0a0a', padding: '1rem', borderRadius: 8, marginBottom: '0.5rem', border: '1px solid #333', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ display: 'flex', gap: '1rem', alignItems: 'center' }}>
                            <div style={{ width: 24, height: 24, background: '#3b82f6', borderRadius: 4 }}></div>
                            <div>
                                <div style={{ color: '#fff', fontWeight: 600 }}>Implement Input Validation</div>
                                <div style={{ color: '#888', fontSize: '0.9rem' }}>Add parameterized queries and input sanitization to prevent SQL injection</div>
                            </div>
                        </div>
                        <span className="risk-badge-low" style={{ background: '#fff', color: '#000' }}>High</span>
                    </div>
                </div>

            </main>
        </div>
    );
}

export default ModuleAnalysis;
