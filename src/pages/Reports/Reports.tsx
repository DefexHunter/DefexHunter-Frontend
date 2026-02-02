import { useState } from 'react';
import Sidebar from '../../components/layout/Sidebar';
import './Reports.css';

function Reports() {
    // Mock Data
    const reports = [
        { id: 1, name: 'E-Commerce ML Analysis', type: 'ML Prediction', generated: '2 hours ago', status: 'Ready' },
        { id: 2, name: 'Banking App Static Analysis', type: 'Static Analysis', generated: '5 hours ago', status: 'Ready' },
        { id: 3, name: 'Healthcare Portal Full Report', type: 'Full Report', generated: '1 day ago', status: 'Ready' },
    ];

    const getTypeBadge = (type: string) => {
        if (type === 'ML Prediction') return <span className="report-type-badge ml">ML Prediction</span>;
        if (type === 'Static Analysis') return <span className="report-type-badge static">Static Analysis</span>;
        return <span className="report-type-badge full">Full Report</span>;
    };

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <header className="page-header-row">
                    <div>
                        <h1 className="page-title">Reports</h1>
                        <p className="page-subtitle">Generate and download comprehensive analysis reports</p>
                    </div>
                    <div className="header-controls">
                        <div className="user-profile">
                            <div className="user-avatar-small"></div>
                        </div>
                    </div>
                </header>

                {/* Generate New Report Section */}
                <div className="content-card">
                    <div className="card-header-flex">
                        <div>
                            <h2>Generate New Report</h2>
                            <p className="light-text">Select report type and download in your preferred format</p>
                        </div>
                        <button className="btn-primary">Generate Report</button>
                    </div>
                </div>

                {/* Report Types Grid */}
                <div className="reports-type-grid">
                    <div className="report-type-card selected">
                        <div className="type-icon-box blue">
                            📊
                        </div>
                        <h3>ML Prediction Report</h3>
                        <p>Detailed machine learning defect predictions with confidence scores and risk classifications</p>
                        <div className="selection-indicator"></div>
                    </div>

                    <div className="report-type-card">
                        <div className="type-icon-box blue">
                            📋
                        </div>
                        <h3>Static Analysis Report</h3>
                        <p>Code quality metrics, complexity analysis, and code smell detection results</p>
                    </div>

                    <div className="report-type-card">
                        <div className="type-icon-box blue">
                            📑
                        </div>
                        <h3>Full Comprehensive Report</h3>
                        <p>Complete analysis including ML predictions, metrics, vulnerabilities, and recommendations</p>
                    </div>
                </div>

                {/* Stats Row */}
                <div className="metrics-grid" style={{ marginTop: '2rem' }}>
                    <div className="metric-card">
                        <div className="metric-icon blue">📄</div>
                        <div className="metric-value">247</div>
                        <div className="metric-label">Modules Analyzed</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">🔴</div>
                        <div className="metric-value">18</div>
                        <div className="metric-label">High Risk Modules</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">🛡️</div>
                        <div className="metric-value">42</div>
                        <div className="metric-label">Vulnerabilities Found</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">🎯</div>
                        <div className="metric-value">94.2%</div>
                        <div className="metric-label">ML Accuracy</div>
                    </div>
                </div>

                {/* Download Options */}
                <div className="content-card">
                    <h3 style={{ marginBottom: '1rem' }}>Download Report</h3>
                    <div className="download-options-row">
                        <button className="download-btn">
                            <span className="file-icon">📄</span> Download as PDF
                        </button>
                        <button className="download-btn">
                            <span className="file-icon">📊</span> Download as CSV
                        </button>
                        <button className="download-btn">
                            <span className="file-icon">📗</span> Download as Excel
                        </button>
                        <button className="download-btn">
                            <span className="file-icon">⚙️</span> Download as JSON
                        </button>
                    </div>
                </div>

                {/* Recent Reports Table */}
                <div className="content-card">
                    <div className="card-header-flex">
                        <h3>Recent Reports</h3>
                        <a href="#" style={{ color: 'var(--primary)', textDecoration: 'none', fontSize: '0.9rem' }}>View All →</a>
                    </div>

                    <div className="projects-table-container">
                        <table className="projects-table">
                            <thead>
                                <tr>
                                    <th>Report Name</th>
                                    <th>Type</th>
                                    <th>Generated</th>
                                    <th>Status</th>
                                    <th style={{ textAlign: 'right' }}>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {reports.map((report) => (
                                    <tr key={report.id}>
                                        <td><span style={{ fontWeight: 500 }}>{report.name}</span></td>
                                        <td>{getTypeBadge(report.type)}</td>
                                        <td className="text-muted">{report.generated}</td>
                                        <td><span className="status-badge active">{report.status}</span></td>
                                        <td style={{ textAlign: 'right' }}>
                                            <button className="btn-outline-sm" style={{ marginRight: '0.5rem' }}>View</button>
                                            <button className="btn-outline-sm">Download</button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>

            </main>
        </div>
    );
}

export default Reports;
