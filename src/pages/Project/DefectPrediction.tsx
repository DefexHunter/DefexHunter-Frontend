import { useNavigate, useParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import ProjectTabs from '../../components/Project/ProjectTabs';
import './Project.css';

function DefectPrediction() {
    const navigate = useNavigate();
    const { id } = useParams();
    const projectId = id ?? 'ecommerce';

    // Mock Data for Predictions
    const predictions = [
        { name: 'authentication.py', path: 'src/core/auth/authentication.py', prob: '87.3%', risk: 'High', confidence: 'High (92%)' },
        { name: 'payment_processor.js', path: 'src/services/payment/processor.js', prob: '72.8%', risk: 'High', confidence: 'High (89%)' },
        { name: 'data_validator.ts', path: 'src/utils/validation/validator.ts', prob: '58.4%', risk: 'Medium', confidence: 'Medium (76%)' },
        { name: 'user_service.java', path: 'src/services/user/UserService.java', prob: '42.6%', risk: 'Medium', confidence: 'Medium (78%)' },
        { name: 'api_controller.rb', path: 'app/controllers/api/base_controller.rb', prob: '18.9%', risk: 'Low', confidence: 'High (91%)' },
    ];

    const getRiskClass = (risk: string) => {
        switch (risk.toLowerCase()) {
            case 'high': return 'risk-badge-high';
            case 'medium': return 'risk-badge-medium';
            case 'low': return 'risk-badge-low';
            default: return '';
        }
    };

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                {/* Header */}
                <div className="project-breadcrumb-row">
                    <div className="breadcrumb-box">
                        <div className="repo-icon"></div>
                        <div>
                            <h2 className="breadcrumb-title">Defect Prediction Results</h2>
                            <p className="breadcrumb-repo">ML-powered defect probability analysis</p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button className="btn-primary-sm">Re-run Analysis</button>
                    </div>
                </div>

                <ProjectTabs />

                {/* Model Info Banner */}
                <div className="content-card">
                    <div className="card-header-flex">
                        <div>
                            <h2>E-Commerce Platform - ML Analysis</h2>
                            <p className="light-text">Random Forest Model • Accuracy: 94.2% • Last run: 2 hours ago</p>
                        </div>
                        <div className="tag-item" style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary)', padding: '0.5rem 1rem', borderRadius: 8 }}>🤖 AI-Powered</div>
                    </div>
                </div>

                {/* Risk Counters */}
                <div className="metrics-grid">
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🔴</div>
                            <span className="risk-badge-high">Critical</span>
                        </div>
                        <div className="metric-value">18</div>
                        <div className="metric-label">High Risk Modules</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟠</div>
                            <span className="risk-badge-medium">Warning</span>
                        </div>
                        <div className="metric-value">64</div>
                        <div className="metric-label">Medium Risk Modules</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟢</div>
                            <span className="risk-badge-low">Safe</span>
                        </div>
                        <div className="metric-value">165</div>
                        <div className="metric-label">Low Risk Modules</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🎯</div>
                        </div>
                        <div className="metric-value">94.2%</div>
                        <div className="metric-label">Model Accuracy</div>
                    </div>
                </div>

                {/* Module Predictions Table */}
                <div className="content-card">
                    <div className="card-header-flex">
                        <h3>Module Predictions</h3>
                        <div className="action-group">
                            <div className="search-bar">
                                <input type="text" placeholder="Search modules..." />
                            </div>
                            <button className="btn-outline-sm active">All</button>
                            <button className="btn-outline-sm">High Risk</button>
                            <button className="btn-outline-sm">Medium</button>
                            <button className="btn-outline-sm">Low</button>
                        </div>
                    </div>

                    <div className="projects-table-container">
                        <table className="projects-table">
                            <thead>
                                <tr>
                                    <th style={{ width: '30%' }}>Module Name</th>
                                    <th>Defect Probability</th>
                                    <th>Confidence</th>
                                    <th>Risk Level</th>
                                    <th style={{ textAlign: 'right' }}>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {predictions.map((item, i) => (
                                    <tr key={i}>
                                        <td>
                                            <div className="project-name-cell">
                                                <div className="project-title">{item.name}</div>
                                                <div className="project-repo">{item.path}</div>
                                            </div>
                                        </td>
                                        <td>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                                <span style={{ fontWeight: 700 }}>{item.prob}</span>
                                                <div style={{ flex: 1, height: 6, width: 100, background: '#e2e8f0', borderRadius: 3 }}>
                                                    <div style={{ width: item.prob, height: '100%', background: 'var(--primary)', borderRadius: 3 }}></div>
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <span style={{ background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e', padding: '0.25rem 0.5rem', borderRadius: 4, fontSize: '0.8rem', fontWeight: 600 }}>
                                                {item.confidence}
                                            </span>
                                        </td>
                                        <td>
                                            <span className={getRiskClass(item.risk)}>{item.risk} Risk</span>
                                        </td>
                                        <td style={{ textAlign: 'right' }}>
                                            <button
                                                className="btn-action"
                                                onClick={() => { void navigate(`/project/${projectId}/analysis/${item.name}`); }}
                                            >
                                                View Details
                                            </button>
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

export default DefectPrediction;
