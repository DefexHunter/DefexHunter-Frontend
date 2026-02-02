import { useNavigate } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import ProjectTabs from '../../components/Project/ProjectTabs';
import './Project.css';

function MetricsResults() {
    const navigate = useNavigate();

    // Mock Data for Module Metrics
    const modules = [
        { name: 'authentication.py', loc: '1,247', complexity: 'High (24.5)', complexityClass: 'high', commits: 87, churn: '32.4%', defects: 12 },
        { name: 'payment_processor.js', loc: '892', complexity: 'Medium (18.2)', complexityClass: 'medium', commits: 64, churn: '24.7%', defects: 8 },
        { name: 'user_service.java', loc: '654', complexity: 'Low (12.6)', complexityClass: 'low', commits: 42, churn: '18.3%', defects: 3 },
        { name: 'data_validator.ts', loc: '723', complexity: 'Medium (16.3)', complexityClass: 'medium', commits: 56, churn: '21.5%', defects: 6 },
        { name: 'api_controller.rb', loc: '445', complexity: 'Low (9.4)', complexityClass: 'low', commits: 31, churn: '14.2%', defects: 2 },
    ];

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                {/* Header */}
                <div className="project-breadcrumb-row">
                    <div className="breadcrumb-box">
                        <div className="repo-icon"></div>
                        <div>
                            <h2 className="breadcrumb-title">Metrics Extraction Results</h2>
                            <p className="breadcrumb-repo">E-Commerce Platform • Analyzed 2 hours ago</p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button className="btn-outline-sm">Export Report</button>
                    </div>
                </div>

                {/* Tabs */}
                <ProjectTabs />

                {/* Status Banner */}
                <div className="content-card">
                    <div className="card-header-flex">
                        <div>
                            <h2>Code Metrics Analysis Complete</h2>
                            <p className="light-text">Successfully extracted metrics from 247 modules</p>
                        </div>
                        <div className="tag-item status-active">Analysis Complete</div>
                    </div>
                </div>

                {/* Metrics Cards */}
                <div className="metrics-grid">
                    <div className="metric-card">
                        <div className="metric-icon blue">📄</div>
                        <div className="metric-value">87,423</div>
                        <div className="metric-label">Lines of Code</div>
                        <div className="metric-trend positive">↑ 8.2% from last week</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">⚙️</div>
                        <div className="metric-value">18.4</div>
                        <div className="metric-label">Avg Cyclomatic Complexity</div>
                        <div className="metric-trend positive">↓ 2.1% improvement</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">🔂</div>
                        <div className="metric-value">1,247</div>
                        <div className="metric-label">Total Commits</div>
                        <div className="metric-trend positive">↑ 42 this week</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">📉</div>
                        <div className="metric-value">24.8%</div>
                        <div className="metric-label">Code Churn Rate</div>
                        <div className="metric-trend positive">↓ 5.3% improvement</div>
                    </div>
                </div>

                {/* Charts */}
                <div className="charts-grid">
                    <div className="content-card">
                        <h3>Complexity Trend Over Time</h3>
                        <p className="light-text">Cyclomatic complexity changes across commits</p>
                        <div className="chart-placeholder dark-bg">
                            📉 Complexity Trend Graph
                        </div>
                    </div>
                    <div className="content-card">
                        <h3>Developer Contributions</h3>
                        <p className="light-text">Code contributions by team members</p>
                        <div className="chart-placeholder dark-bg">
                            📊 Contributions Distribution
                        </div>
                    </div>
                </div>

                {/* Module Details Table */}
                <div className="content-card">
                    <div className="card-header-flex">
                        <h3>Module Metrics Details</h3>
                        <div className="action-group">
                            <button className="btn-outline-sm active">All</button>
                            <button className="btn-outline-sm">High Risk</button>
                            <button className="btn-outline-sm">Medium Risk</button>
                            <button className="btn-outline-sm">Low Risk</button>
                        </div>
                    </div>

                    <div className="projects-table-container">
                        <table className="projects-table">
                            <thead>
                                <tr>
                                    <th>Module Name</th>
                                    <th>LOC</th>
                                    <th>Complexity</th>
                                    <th>Commits</th>
                                    <th>Churn</th>
                                    <th>Defects</th>
                                    <th>Trend</th>
                                </tr>
                            </thead>
                            <tbody>
                                {modules.map((module, i) => (
                                    <tr key={i}>
                                        <td>
                                            <div className="module-name">{module.name}</div>
                                        </td>
                                        <td>{module.loc}</td>
                                        <td>
                                            <span className={`risk-badge-${module.complexityClass}`}>
                                                {module.complexity}
                                            </span>
                                        </td>
                                        <td>{module.commits}</td>
                                        <td>{module.churn}</td>
                                        <td>{module.defects}</td>
                                        <td><div className="status-badge active" style={{ width: 20, height: 20, padding: 0 }}></div></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            </main >
        </div >
    );
}

export default MetricsResults;
