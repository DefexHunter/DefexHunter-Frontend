import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import { listProjects, deleteProject } from '../../services/projectService';
import type { ApiProject } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import { clearProjectFlowArtifacts } from '../../utils/projectFlowCache';
import './Project.css';

let cachedProjects: ApiProject[] | null = null;

function Project() {
    const navigate = useNavigate();
    const { clearProjectEntry } = useProjectFlow();
    const [searchTerm, setSearchTerm] = useState('');
    const [projects, setProjects] = useState<ApiProject[]>(() => cachedProjects ?? []);
    const [isLoading, setIsLoading] = useState(() => cachedProjects === null);
    const [error, setError] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [projectPendingDelete, setProjectPendingDelete] = useState<ApiProject | null>(null);

    useEffect(() => {
        void loadProjects();
    }, []);

    async function loadProjects() {
        if (cachedProjects === null) {
            setIsLoading(true);
        }
        setError(null);
        try {
            const data = await listProjects();
            cachedProjects = data;
            setProjects(data);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Failed to load projects.');
        } finally {
            setIsLoading(false);
        }
    }

    async function handleConfirmDelete() {
        if (!projectPendingDelete) return;
        const projectId = projectPendingDelete.id;
        setDeletingId(projectId);
        try {
            await deleteProject(projectId);
            clearProjectEntry(projectId);
            clearProjectFlowArtifacts(projectId);
            setProjects(prev => {
                const next = prev.filter(p => p.id !== projectId);
                cachedProjects = next;
                return next;
            });
            setProjectPendingDelete(null);
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Failed to delete project.');
        } finally {
            setDeletingId(null);
        }
    }

    const normalizedSearchTerm = searchTerm.trim().toLowerCase();
    const filteredProjects = projects.filter(p =>
        p.name.toLowerCase().includes(normalizedSearchTerm) ||
        p.repo_full_name.toLowerCase().includes(normalizedSearchTerm) ||
        p.branch.toLowerCase().includes(normalizedSearchTerm)
    );

    const formatDate = (iso: string) => {
        const d = new Date(iso);
        const diff = Date.now() - d.getTime();
        const mins = Math.floor(diff / 60000);
        if (mins < 1) return 'just now';
        if (mins < 60) return `${mins} min${mins > 1 ? 's' : ''} ago`;
        const hrs = Math.floor(mins / 60);
        if (hrs < 24) return `${hrs} hour${hrs > 1 ? 's' : ''} ago`;
        const days = Math.floor(hrs / 24);
        return `${days} day${days > 1 ? 's' : ''} ago`;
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
                </header>

                <div className="content-card full-width">
                    <div className="card-header-flex">
                        <div>
                            <h2>All Projects</h2>
                            <p className="light-text">
                                {isLoading ? 'Loading…' : `${filteredProjects.length} project${filteredProjects.length !== 1 ? 's' : ''}`}
                            </p>
                        </div>
                        <div className="project-card-controls">
                            <div className="search-bar project-search-bar">
                                <span className="search-icon">🔍</span>
                                <input
                                    type="search"
                                    aria-label="Search projects"
                                    placeholder="Search projects..."
                                    value={searchTerm}
                                    onChange={e => setSearchTerm(e.target.value)}
                                />
                            </div>
                            <div className="action-group">
                                <button className="btn-outline-sm" onClick={() => { void loadProjects(); }} disabled={isLoading}>
                                    {isLoading ? '↻' : '↺ Refresh'}
                                </button>
                                <button className="btn-primary-sm" onClick={() => { void navigate('/project/new/connect'); }}>+ New Project</button>
                            </div>
                        </div>
                    </div>

                    {error && (
                        <div style={{ padding: '1rem', color: 'var(--danger, #ef4444)', background: 'rgba(239,68,68,0.1)', borderRadius: '8px', marginBottom: '1rem' }}>
                            {error}
                        </div>
                    )}

                    {isLoading ? (
                        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                            <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⏳</div>
                            Loading projects…
                        </div>
                    ) : filteredProjects.length === 0 ? (
                        <div style={{ textAlign: 'center', padding: '3rem', color: 'var(--text-muted)' }}>
                            <div style={{ fontSize: '3rem', marginBottom: '1rem' }}>📂</div>
                            <p style={{ marginBottom: '1rem' }}>
                                {searchTerm ? 'No projects match your search.' : 'No projects yet.'}
                            </p>
                            {!searchTerm && (
                                <button className="btn-primary-sm" onClick={() => { void navigate('/project/new/connect'); }}>
                                    Create your first project
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="projects-table-container">
                            <table className="projects-table">
                                <thead>
                                    <tr>
                                        <th style={{ width: '30%' }}>Project Name</th>
                                        <th>Repository</th>
                                        <th>Branch</th>
                                        <th>Status</th>
                                        <th>Created</th>
                                        <th style={{ textAlign: 'right' }}>Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {filteredProjects.map(project => (
                                        <tr key={project.id}>
                                            <td>
                                                <div className="project-name-cell">
                                                    <div className="project-title">{project.name}</div>
                                                    <div className="project-repo">{project.repo_full_name}</div>
                                                </div>
                                            </td>
                                            <td>
                                                <a
                                                    href={`https://github.com/${project.repo_full_name}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-muted"
                                                    style={{ textDecoration: 'none' }}
                                                >
                                                    <span className="type-badge github">GitHub</span>
                                                </a>
                                            </td>
                                            <td className="text-muted">
                                                <code style={{ fontSize: '0.8rem' }}>{project.branch}</code>
                                            </td>
                                            <td>
                                                <span className={`status-badge ${project.status === 'ACTIVE' ? 'active' : ''}`}>
                                                    {project.status === 'ACTIVE' ? 'Active' : 'Archived'}
                                                </span>
                                            </td>
                                            <td className="text-muted">{formatDate(project.created_at)}</td>
                                            <td className="project-actions-cell">
                                                <div className="project-row-actions">
                                                    <button
                                                        className="btn-action"
                                                        onClick={() => { void navigate(`/project/${project.id}`); }}
                                                    >
                                                        Open
                                                    </button>
                                                    <button
                                                        className="btn-outline-sm project-delete-btn"
                                                        onClick={() => setProjectPendingDelete(project)}
                                                        disabled={deletingId === project.id}
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>

                {projectPendingDelete && (
                    <div className="modal-backdrop" role="presentation" onClick={() => {
                        if (!deletingId) setProjectPendingDelete(null);
                    }}>
                        <div
                            className="delete-modal"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="delete-project-title"
                            onClick={(event) => event.stopPropagation()}
                        >
                            <div className="delete-modal-icon">!</div>
                            <div>
                                <h3 id="delete-project-title">Delete project?</h3>
                                <p>
                                    This will permanently delete <strong>{projectPendingDelete.name}</strong> and its associated analysis data.
                                </p>
                                <div className="delete-modal-project">
                                    {projectPendingDelete.repo_full_name}
                                </div>
                            </div>
                            <div className="delete-modal-actions">
                                <button
                                    className="btn-outline-sm"
                                    onClick={() => setProjectPendingDelete(null)}
                                    disabled={Boolean(deletingId)}
                                >
                                    Cancel
                                </button>
                                <button
                                    className="btn-danger-sm"
                                    onClick={() => { void handleConfirmDelete(); }}
                                    disabled={Boolean(deletingId)}
                                >
                                    Delete Project
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}

export default Project;
