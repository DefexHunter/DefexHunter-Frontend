import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import './Project.css';

function Project() {
    const navigate = useNavigate();
    const [searchTerm, setSearchTerm] = useState('');

    // Mock Data matching the image
    const projects = [
        { id: 'ecommerce', name: 'E-Commerce Platform', repo: 'github.com/company/ecommerce', type: 'GitHub', lastAnalyzed: '2 hours ago', status: 'Active' },
        { id: 'banking', name: 'Mobile Banking App', repo: 'gitlab.com/finance/banking-app', type: 'GitLab', lastAnalyzed: '5 hours ago', status: 'Analyzing' },
        { id: 'healthcare', name: 'Healthcare Portal', repo: 'Local upload • 2.4 GB', type: 'Local', lastAnalyzed: '1 day ago', status: 'Active' },
        { id: 'crm', name: 'CRM System', repo: 'github.com/enterprise/crm', type: 'GitHub', lastAnalyzed: '3 days ago', status: 'Active' },
        { id: 'analytics', name: 'Analytics Dashboard', repo: 'gitlab.com/data/analytics', type: 'GitLab', lastAnalyzed: '1 week ago', status: 'Error' },
    ];

    const getStatusClass = (status: string) => {
        switch (status.toLowerCase()) {
            case 'active': return 'status-badge active';
            case 'analyzing': return 'status-badge analyzing';
            case 'error': return 'status-badge error';
            default: return 'status-badge';
        }
    };

    const getTypeClass = (type: string) => {
        switch (type.toLowerCase()) {
            case 'github': return 'type-badge github';
            case 'gitlab': return 'type-badge gitlab';
            case 'local': return 'type-badge local';
            default: return 'type-badge';
        }
    };

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <header className="page-header-row">
                    <div>
                        <h1 className="page-title">Projects</h1>
                        <p className="page-subtitle">Manage and monitor all your analyzed projects</p>
                    </div>
                    <div className="header-controls">
                        <div className="search-bar">
                            <span className="search-icon">🔍</span>
                            <input
                                type="text"
                                placeholder="Search projects..."
                                value={searchTerm}
                                onChange={e => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <div className="user-profile">
                            <div className="user-avatar-small"></div>
                        </div>
                    </div>
                </header>

                <div className="content-card full-width">
                    <div className="card-header-flex">
                        <div>
                            <h2>All Projects</h2>
                            <p className="light-text">12 total projects • 3 active analyses</p>
                        </div>
                        <div className="action-group">
                            <button className="btn-outline-sm">Filter</button>
                            <button className="btn-primary-sm" onClick={() => navigate('/project/new')}>+ New Project</button>
                        </div>
                    </div>

                    <div className="projects-table-container">
                        <table className="projects-table">
                            <thead>
                                <tr>
                                    <th style={{ width: '30%' }}>Project Name</th>
                                    <th>Repository Type</th>
                                    <th>Last Analyzed</th>
                                    <th>Status</th>
                                    <th style={{ textAlign: 'right' }}>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {projects.map(project => (
                                    <tr key={project.id}>
                                        <td>
                                            <div className="project-name-cell">
                                                <div className="project-title">{project.name}</div>
                                                <div className="project-repo">{project.repo}</div>
                                            </div>
                                        </td>
                                        <td>
                                            <span className={getTypeClass(project.type)}>{project.type}</span>
                                        </td>
                                        <td className="text-muted">{project.lastAnalyzed}</td>
                                        <td>
                                            <span className={getStatusClass(project.status)}>{project.status}</span>
                                        </td>
                                        <td style={{ textAlign: 'right' }}>
                                            <button
                                                className="btn-action"
                                                onClick={() => navigate(`/project/${project.id}`)}
                                            >
                                                Open Project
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

export default Project;
