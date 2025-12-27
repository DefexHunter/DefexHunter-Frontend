import Sidebar from '../../components/layout/Sidebar';
import './Dashboard.css';

function Dashboard() {
    return (
        <div className="dashboard-container">
            <Sidebar />

            <main className="dashboard-main">
                <header className="dashboard-header">
                    <div>
                        <h1 className="page-title">Dashboard</h1>
                        <p className="page-subtitle">Overview of your security posture</p>
                    </div>
                    <div className="header-actions">
                        <button className="btn-secondary">Export Report</button>
                        <button className="btn-primary">+ Add Asset</button>
                    </div>
                </header>

                {/* Stats Grid */}
                <div className="stats-grid">
                    <div className="stat-card">
                        <div className="stat-header">
                            <span className="stat-label">Total Assets</span>
                            <span className="stat-icon info">📦</span>
                        </div>
                        <div className="stat-value">1,248</div>
                        <div className="stat-trend positive">
                            <span>↑ 12%</span> from last month
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-header">
                            <span className="stat-label">Active Threats</span>
                            <span className="stat-icon danger">⚠️</span>
                        </div>
                        <div className="stat-value">23</div>
                        <div className="stat-trend negative">
                            <span>↑ 5</span> new detected
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-header">
                            <span className="stat-label">Risk Score</span>
                            <span className="stat-icon text-accent">🎯</span>
                        </div>
                        <div className="stat-value">B+</div>
                        <div className="stat-trend positive">
                            <span>Improved</span> from B-
                        </div>
                    </div>

                    <div className="stat-card">
                        <div className="stat-header">
                            <span className="stat-label">Uptime</span>
                            <span className="stat-icon success">⚡</span>
                        </div>
                        <div className="stat-value">99.9%</div>
                        <div className="stat-trend neutral">
                            <span>Stable</span> last 30 days
                        </div>
                    </div>
                </div>

                {/* Content Area Placeholders */}
                <div className="dashboard-content">
                    <div className="content-card map-placeholder">
                        <h3>Global Threat Map</h3>
                        <div className="placeholder-box">
                            Map Visualization Component
                        </div>
                    </div>

                    <div className="content-card">
                        <h3>Recent Alerts</h3>
                        <div className="table-wrapper">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Severity</th>
                                        <th>Asset</th>
                                        <th>Threat Type</th>
                                        <th>Time</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    <tr>
                                        <td><span className="badge high">High</span></td>
                                        <td>Server-DB-01</td>
                                        <td>SQL Injection Attempt</td>
                                        <td>10 mins ago</td>
                                        <td><span className="status open">Open</span></td>
                                    </tr>
                                    <tr>
                                        <td><span className="badge medium">Medium</span></td>
                                        <td>API-Gateway</td>
                                        <td>Abnormal Traffic</td>
                                        <td>1 hour ago</td>
                                        <td><span className="status open">Investigating</span></td>
                                    </tr>
                                    <tr>
                                        <td><span className="badge low">Low</span></td>
                                        <td>Internal-Wiki</td>
                                        <td>Failed Login</td>
                                        <td>2 hours ago</td>
                                        <td><span className="status closed">Resolved</span></td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}

export default Dashboard;
