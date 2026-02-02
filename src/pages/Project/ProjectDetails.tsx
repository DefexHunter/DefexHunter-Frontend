import { useNavigate } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import ProjectTabs from '../../components/Project/ProjectTabs';
import './Project.css';

function ProjectDetails() {
    const navigate = useNavigate();

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                {/* Top Nav / Breadcrumb */}
                <div className="project-breadcrumb-row">
                    <div className="breadcrumb-box">
                        <div className="repo-icon"></div>
                        <div>
                            <h2 className="breadcrumb-title">E-Commerce Platform</h2>
                            <p className="breadcrumb-repo">github.com/company/ecommerce</p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <div className="search-bar">
                            <input type="text" placeholder="Search in project..." />
                        </div>
                        <div className="icon-btn">🔔</div>
                        <div className="user-icon"></div>
                    </div>
                </div>

                {/* Main Header Card */}
                <div className="content-card">
                    <div className="card-header-flex">
                        <div>
                            <h1>E-Commerce Platform</h1>
                            <div className="meta-tags">
                                <span className="tag-item">GitHub Repository</span>
                                <span className="tag-item">Last analyzed 2 hours ago</span>
                                <span className="tag-item status-active">Active</span>
                            </div>
                        </div>
                        <div className="action-group">
                            <button className="btn-outline-sm">Refresh Data</button>
                            <button className="btn-primary-sm">Run Analysis</button>
                        </div>
                    </div>
                </div>

                {/* Tabs */}
                <ProjectTabs />

                {/* Metric Cards Row */}
                <div className="metrics-grid">
                    <div className="metric-card">
                        <div className="metric-icon blue">📄</div>
                        <div className="metric-value">1,247</div>
                        <div className="metric-label">Total Files</div>
                        <div className="metric-trend positive">↑ 12% from last week</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">📝</div>
                        <div className="metric-value">87.4K</div>
                        <div className="metric-label">Lines of Code</div>
                        <div className="metric-trend positive">↑ 8% from last week</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">🔂</div>
                        <div className="metric-value">342</div>
                        <div className="metric-label">Total Commits</div>
                        <div className="metric-trend positive">↑ 24 this week</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">👥</div>
                        <div className="metric-value">8</div>
                        <div className="metric-label">Contributors</div>
                        <div className="metric-trend neutral">2 active today</div>
                    </div>
                </div>

                {/* Charts Row */}
                <div className="charts-grid">
                    <div className="content-card">
                        <h3>Code Complexity Trend</h3>
                        <p className="light-text">Average cyclomatic complexity over time</p>
                        <div className="chart-placeholder dark-bg">
                            📊 Complexity Graph Placeholder
                        </div>
                    </div>
                    <div className="content-card">
                        <h3>Code Quality Score</h3>
                        <p className="light-text">Overall maintainability and quality metrics</p>
                        <div className="chart-placeholder dark-bg">
                            📈 Quality Score Chart Placeholder
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}

export default ProjectDetails;
