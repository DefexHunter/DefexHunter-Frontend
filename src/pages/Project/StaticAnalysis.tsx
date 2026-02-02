import { useNavigate } from 'react-router-dom';
import ProjectTabs from '../../components/Project/ProjectTabs';
import Sidebar from '../../components/layout/Sidebar';
import './Project.css';

function StaticAnalysis() {
    const navigate = useNavigate();

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                {/* Header */}
                <div className="project-breadcrumb-row">
                    <div className="breadcrumb-box">
                        <div className="repo-icon"></div>
                        <div>
                            <h2 className="breadcrumb-title">Code Static Analysis</h2>
                            <p className="breadcrumb-repo">Real-time code quality and security analysis</p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button className="btn-primary-sm">Run Full Scan</button>
                    </div>
                </div>

                <ProjectTabs />

                <div className="analysis-layout-split">
                    {/* Left Creator: File Explorer & Code */}
                    <div className="analysis-left-col">
                        {/* File Explorer */}
                        <div className="content-card">
                            <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                                <h3>File Explorer</h3>
                                <span className="tag-item">247 files</span>
                            </div>

                            <div className="file-tree">
                                <div className="tree-item folder closed">src</div>
                                <div className="tree-item file active">
                                    <span style={{ marginRight: 'auto' }}>📄 authentication.py</span>
                                    <span className="risk-text">5 issues</span>
                                </div>
                                <div className="tree-item file">
                                    <span style={{ marginRight: 'auto' }}>📄 payment_processor.js</span>
                                    <span className="risk-text">5 issues</span>
                                </div>
                                <div className="tree-item folder closed">tests</div>
                                <div className="tree-item folder closed">utils</div>
                            </div>
                        </div>

                        {/* Code Viewer */}
                        <div className="content-card no-padding">
                            <div className="code-header">
                                <span>authentication.py</span>
                                <div className="btn-group">
                                    <button className="btn-xs">Copy</button>
                                    <button className="btn-xs">Download</button>
                                </div>
                            </div>
                            <div className="code-viewer">
                                <div className="code-line">
                                    <span className="line-num">1</span>
                                    <span className="code-content">import hashlib</span>
                                </div>
                                <div className="code-line">
                                    <span className="line-num">2</span>
                                    <span className="code-content">import jwt</span>
                                </div>
                                <div className="code-line">
                                    <span className="line-num">3</span>
                                    <span className="code-content">from database import db</span>
                                </div>
                                <div className="code-line">
                                    <span className="line-num">4</span>
                                </div>
                                <div className="code-line">
                                    <span className="line-num">5</span>
                                    <span className="code-content">def authenticate_user(username, password):</span>
                                </div>
                                <div className="code-line error-line">
                                    <span className="line-num">6</span>
                                    <span className="code-content">    query = f"SELECT * FROM users WHERE username = '{'{username}'}'"</span>
                                </div>
                                <div className="code-line">
                                    <span className="line-num">7</span>
                                    <span className="code-content">    user = db.execute(query)</span>
                                </div>
                                <div className="code-line error-line">
                                    <span className="line-num">8</span>
                                    <span className="code-content">    if user and user.password == hashlib.md5(password):</span>
                                </div>
                                <div className="code-line">
                                    <span className="line-num">9</span>
                                    <span className="code-content">        return generate_token(user)</span>
                                </div>
                                <div className="code-line">
                                    <span className="line-num">10</span>
                                    <span className="code-content">        return None</span>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Right Creator: Metrics & Issues */}
                    <div className="analysis-right-col">

                        {/* Maintainability Index */}
                        <div className="content-card">
                            <div className="card-header-flex" style={{ marginBottom: '1rem' }}>
                                <h3>Maintainability Index</h3>
                                <div className="score-badge">42 / 100</div>
                            </div>

                            <div className="stat-row">
                                <span>Cyclomatic Complexity</span>
                                <strong>24.5</strong>
                            </div>
                            <div className="stat-row">
                                <span>Lines of Code</span>
                                <strong>1,247</strong>
                            </div>
                            <div className="stat-row">
                                <span>Code Duplication</span>
                                <strong>18.4%</strong>
                            </div>
                            <div className="stat-row" style={{ border: 'none' }}>
                                <span>Technical Debt</span>
                                <strong>3.2 days</strong>
                            </div>
                        </div>

                        {/* Code Smells */}
                        <div className="content-card">
                            <div className="card-header-flex" style={{ marginBottom: '1rem' }}>
                                <h3>Code Smells</h3>
                                <span className="risk-text-bg">8 detected</span>
                            </div>

                            <div className="issue-card critical">
                                <div className="issue-header">
                                    <strong>SQL Injection Vulnerability</strong>
                                    <span className="priority-badge critical">Critical</span>
                                </div>
                                <p className="issue-desc">Unsanitized user input in SQL query</p>
                                <div className="issue-loc">📍 Line 6 • authenticate_user()</div>
                            </div>

                            <div className="issue-card critical">
                                <div className="issue-header">
                                    <strong>Weak Cryptographic Hash</strong>
                                    <span className="priority-badge critical">Critical</span>
                                </div>
                                <p className="issue-desc">Using deprecated MD5 for password hashing</p>
                                <div className="issue-loc">📍 Line 8 • authenticate_user()</div>
                            </div>

                            <div className="issue-card warning">
                                <div className="issue-header">
                                    <strong>Long Method</strong>
                                    <span className="priority-badge warning">High</span>
                                </div>
                                <p className="issue-desc">Method exceeds 100 lines - refactoring needed</p>
                                <div className="issue-loc">📍 Line 5-124 • authenticate_user()</div>
                            </div>
                        </div>

                        {/* Recommendations */}
                        <div className="content-card dark-theme">
                            <h3 style={{ color: 'white', marginBottom: '1rem' }}>Recommendations</h3>

                            <div className="rec-item">
                                <div className="rec-num">1</div>
                                <span>Use parameterized queries to prevent SQL injection</span>
                            </div>
                            <div className="rec-item">
                                <div className="rec-num">2</div>
                                <span>Replace MD5 with bcrypt or Argon2 for secure password hashing</span>
                            </div>
                            <div className="rec-item">
                                <div className="rec-num">3</div>
                                <span>Break down authenticate_user() into smaller, testable functions</span>
                            </div>
                            <div className="rec-item">
                                <div className="rec-num">4</div>
                                <span>Add input validation and sanitization layer</span>
                            </div>
                        </div>

                    </div>
                </div>

            </main>
        </div>
    );
}

export default StaticAnalysis;
