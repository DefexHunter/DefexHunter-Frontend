import { useNavigate } from 'react-router-dom';
import ProjectTabs from '../../components/Project/ProjectTabs';
import Sidebar from '../../components/layout/Sidebar';
import './Project.css';

function VisualAnalyzer() {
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
                            <h2 className="breadcrumb-title">Visual Artifacts Analyzer</h2>
                            <p className="breadcrumb-repo">Analyze UML diagrams for structural issues and violations</p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button className="btn-outline-sm">Export Report</button>
                    </div>
                </div>

                <ProjectTabs />

                <div className="analysis-layout-split">
                    <div className="analysis-left-col">
                        {/* Upload Zone */}
                        <div className="content-card text-center" style={{ padding: '3rem' }}>
                            <div className="upload-icon-circle">🟦</div>
                            <h3>Upload UML Diagram</h3>
                            <p className="light-text">Drag and drop your diagram file</p>
                            <button className="btn-outline-sm" style={{ marginTop: '1rem' }}>Browse Files</button>
                            <p className="tiny-text" style={{ marginTop: '1rem' }}>PNG, JPG, SVG, XMI • Max 10 MB</p>
                        </div>
                    </div>

                    <div className="analysis-right-col" style={{ flex: 1.5 }}>
                        <div className="content-card">
                            <div className="card-header-flex">
                                <h3>Diagram Preview</h3>
                                <span className="tag-item">Class Diagram</span>
                            </div>
                            <div className="chart-placeholder dark-bg" style={{ height: 300 }}>
                                🖼️ UML Class Diagram Preview
                            </div>
                        </div>
                    </div>
                </div>

                {/* Counters */}
                <div className="metrics-grid">
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟦</div>
                            <span className="priority-badge critical">Critical</span>
                        </div>
                        <div className="metric-value">7</div>
                        <div className="metric-label">Missing Relationships</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟦</div>
                            <span className="priority-badge warning">Warning</span>
                        </div>
                        <div className="metric-value">4</div>
                        <div className="metric-label">Circular Dependencies</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟦</div>
                            <span className="priority-badge warning">Warning</span>
                        </div>
                        <div className="metric-value">11</div>
                        <div className="metric-label">Naming Convention Errors</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟦</div>
                            <span className="priority-badge critical">Critical</span>
                        </div>
                        <div className="metric-value">9</div>
                        <div className="metric-label">Design Rule Violations</div>
                    </div>
                </div>

                {/* Issues List */}
                <div className="content-card">
                    <div className="card-header-flex">
                        <h3>Detected Issues</h3>
                        <div className="action-group">
                            <button className="btn-outline-sm active">All Issues</button>
                            <button className="btn-outline-sm">Missing</button>
                            <button className="btn-outline-sm">Circular</button>
                            <button className="btn-outline-sm">Naming</button>
                        </div>
                    </div>

                    {/* Issue Item 1 */}
                    <div className="issue-row">
                        <div className="issue-icon-box red">
                            Missing
                        </div>
                        <div className="issue-content">
                            <div className="issue-top-row">
                                <strong>Missing Inheritance Relationship</strong>
                                <span className="priority-badge critical-light">High Severity</span>
                            </div>
                            <p className="light-text">The class</p>
                            <div className="code-snippet-box">
                                <span className="snippet-label">AFFECTED CLASSES:</span>
                                <div className="snippet-val">UserService, BaseService</div>
                            </div>
                            <div className="issue-loc">📍 Class Diagram • Layer: Service Layer</div>
                        </div>
                    </div>

                    {/* Issue Item 2 */}
                    <div className="issue-row">
                        <div className="issue-icon-box orange">
                            Circular
                        </div>
                        <div className="issue-content">
                            <div className="issue-top-row">
                                <strong>Circular Dependency Detected</strong>
                                <span className="priority-badge warning-light">Medium</span>
                            </div>
                            <p className="light-text">A circular dependency exists between</p>
                            <div className="code-snippet-box">
                                <span className="snippet-label">DEPENDENCY CHAIN:</span>
                                <div className="snippet-val">OrderController → PaymentService → OrderValidator → OrderController</div>
                            </div>
                            <div className="issue-loc">📍 Class Diagram • Layer: Controller/Service</div>
                        </div>
                    </div>

                    {/* Issue Item 3 */}
                    <div className="issue-row">
                        <div className="issue-icon-box orange">
                            Naming
                        </div>
                        <div className="issue-content">
                            <div className="issue-top-row">
                                <strong>Naming Convention Violation</strong>
                                <span className="priority-badge warning-light">Medium</span>
                            </div>
                            <p className="light-text">Class name</p>
                            <div className="code-snippet-box">
                                <span className="snippet-label">SUGGESTED FIX:</span>
                                <div className="snippet-val">Rename</div>
                            </div>
                            <div className="issue-loc">📍 Class Diagram • Layer: Data Access Layer</div>
                        </div>
                    </div>

                </div>

            </main>
        </div>
    );
}

export default VisualAnalyzer;
