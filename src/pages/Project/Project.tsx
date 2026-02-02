import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import { projectService } from '../../services/projectService';
import type { Project as ProjectType } from '../../types';
import './Project.css';

function Project() {
    const navigate = useNavigate();
    const [searchTerm, setSearchTerm] = useState('');
    const [projects, setProjects] = useState<ProjectType[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchProjects = async () => {
            // Simulate network delay loading state
            setLoading(true);
            try {
                const data = await projectService.getProjects();
                setProjects(data);
            } catch (error) {
                console.error("Failed to fetch projects:", error);
            } finally {
                setLoading(false);
            }
        };

        fetchProjects();
    }, []);

    const filteredProjects = projects.filter(project =>
        project.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        project.description.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <header className="project-header">
                    <div>
                        <h1 className="page-title">Projects</h1>
                        <p className="page-subtitle">Manage your security initiatives</p>
                    </div>
                    <div className="project-controls">
                        <div className="search-input-wrapper">
                            <span className="search-icon">🔍</span>
                            <input
                                type="text"
                                className="search-input"
                                placeholder="Search projects..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                            />
                        </div>
                        <button className="btn-primary" onClick={() => navigate('/project/new')}>+ New Project</button>
                    </div>
                </header>

                {loading ? (
                    <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                        Loading projects...
                    </div>
                ) : (
                    <div className="projects-grid">
                        {filteredProjects.map((project) => (
                            <div key={project.id} className="project-card">
                                <div className="project-top">
                                    <div className="project-icon">{project.icon}</div>
                                    <span className={`project-status status-${project.status.toLowerCase().replace(' ', '-')}`}>
                                        {project.status}
                                    </span>
                                </div>

                                <div className="project-info">
                                    <h3>{project.title}</h3>
                                    <p className="project-desc">{project.description}</p>
                                </div>

                                <div className="project-meta">
                                    <div className="meta-item">
                                        <span>🕒</span> {project.lastUpdated}
                                    </div>
                                    <div className="project-users">
                                        {[...Array(3)].map((_, i) => (
                                            <div key={i} className="user-avatar" style={{ zIndex: 3 - i }}>
                                                {String.fromCharCode(65 + i)}
                                            </div>
                                        ))}
                                        {project.users > 3 && (
                                            <div className="user-avatar" style={{ zIndex: 0 }}>
                                                +{project.users - 3}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </main>
        </div>
    );
}

export default Project;
