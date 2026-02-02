import { useNavigate } from 'react-router-dom';
import ProjectTabs from '../../components/Project/ProjectTabs';
import Sidebar from '../../components/layout/Sidebar';
import './Project.css';

function TextualAnalyzer() {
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
                            <h2 className="breadcrumb-title">Textual Artifacts Analyzer</h2>
                            <p className="breadcrumb-repo">Analyze user stories and requirements for quality issues</p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button className="btn-primary-sm">New Analysis</button>
                    </div>
                </div>

                <ProjectTabs />

                {/* Upload Zone */}
                <div className="content-card text-center" style={{ padding: '3rem' }}>
                    <div className="upload-icon-circle">🟦</div>
                    <h3>Upload Requirements Document</h3>
                    <p className="light-text">Drag and drop your user stories or requirements file here</p>
                    <button className="btn-outline-sm" style={{ marginTop: '1rem' }}>Browse Files</button>
                    <p className="tiny-text" style={{ marginTop: '1rem' }}>Supported formats: TXT, DOC, DOCX, PDF • Maximum size: 10 MB</p>
                </div>

                {/* Counters */}
                <div className="metrics-grid">
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟦</div>
                            <span className="priority-badge critical">Critical</span>
                        </div>
                        <div className="metric-value">12</div>
                        <div className="metric-label">Ambiguous Items</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟦</div>
                            <span className="priority-badge warning">Warning</span>
                        </div>
                        <div className="metric-value">8</div>
                        <div className="metric-label">Missing Requirements</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟦</div>
                            <span className="priority-badge info">Info</span>
                        </div>
                        <div className="metric-value">5</div>
                        <div className="metric-label">Duplicate Items</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟦</div>
                            <span className="priority-badge critical">Critical</span>
                        </div>
                        <div className="metric-value">3</div>
                        <div className="metric-label">Contradictory Items</div>
                    </div>
                </div>

                {/* Issues List */}
                <div className="content-card">
                    <div className="card-header-flex">
                        <h3>Detected Issues</h3>
                        <div className="action-group">
                            <button className="btn-outline-sm active">All Issues</button>
                            <button className="btn-outline-sm">Ambiguous</button>
                            <button className="btn-outline-sm">Missing</button>
                            <button className="btn-outline-sm">Duplicate</button>
                        </div>
                    </div>

                    {/* Issue Item 1 */}
                    <div className="issue-row">
                        <div className="issue-icon-box red">
                            Ambiguous
                        </div>
                        <div className="issue-content">
                            <div className="issue-top-row">
                                <strong>Ambiguous Requirement Detected</strong>
                                <span className="priority-badge critical-light">Ambiguous</span>
                            </div>
                            <p className="light-text">The requirement contains vague terminology that may lead to multiple interpretations.</p>
                            <div className="code-snippet-box">
                                <span className="snippet-label">REQUIREMENT EXCERPT:</span>
                                <div className="snippet-val">The system should handle data quickly.</div>
                            </div>
                            <div className="issue-loc">📍 User Story #12 • Line 47</div>
                        </div>
                    </div>

                    {/* Issue Item 2 */}
                    <div className="issue-row">
                        <div className="issue-icon-box orange">
                            Missing
                        </div>
                        <div className="issue-content">
                            <div className="issue-top-row">
                                <strong>Missing Acceptance Criteria</strong>
                                <span className="priority-badge warning-light">Missing</span>
                            </div>
                            <p className="light-text">This user story lacks clear acceptance criteria for validation.</p>
                            <div className="code-snippet-box">
                                <span className="snippet-label">USER STORY:</span>
                                <div className="snippet-val">As a user, I want to view my profile so that I can update my information.</div>
                            </div>
                            <div className="issue-loc">📍 User Story #8 • Line 32</div>
                        </div>
                    </div>

                    {/* Issue Item 3 */}
                    <div className="issue-row">
                        <div className="issue-icon-box blue-alert">
                            Duplicate
                        </div>
                        <div className="issue-content">
                            <div className="issue-top-row">
                                <strong>Duplicate Requirement Found</strong>
                                <span className="priority-badge info-light">Duplicate</span>
                            </div>
                            <p className="light-text">This requirement appears to be duplicated in multiple locations.</p>
                            <div className="code-snippet-box">
                                <span className="snippet-label">DUPLICATE FOUND:</span>
                                <div className="snippet-val">Users must be logged in to access the dashboard.</div>
                            </div>
                            <div className="issue-loc">📍 User Story #15 • Line 68 & Story #5 • Line 22</div>
                        </div>
                    </div>
                </div>

                {/* Recommendations */}
                <div className="content-card dark-theme">
                    <h3 style={{ color: 'white', marginBottom: '1rem' }}>AI-Powered Improvement Suggestions</h3>

                    <div className="rec-item">
                        <div className="rec-num">1</div>
                        <span>Reword "quickly" to specific time constraint (e.g., "within 2 seconds")</span>
                    </div>
                    <div className="rec-item">
                        <div className="rec-num">2</div>
                        <span>Add measurable acceptance criteria: "Given user is on profile page, when they click edit..."</span>
                    </div>
                    <div className="rec-item">
                        <div className="rec-num">3</div>
                        <span>Consolidate duplicate authentication requirements into a single, comprehensive security requirement</span>
                    </div>
                    <div className="rec-item">
                        <div className="rec-num">4</div>
                        <span>Use the INVEST criteria (Independent, Negotiable, Valuable, Estimable, Small, Testable) to improve user story quality</span>
                    </div>
                </div>

            </main>
        </div>
    );
}

export default TextualAnalyzer;
