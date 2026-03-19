import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import ProjectTabs from '../../components/Project/ProjectTabs';
import { getProject, getExtractionStatus, triggerExtraction } from '../../services/projectService';
import type { ApiProject, ExtractionStatus } from '../../types';
import './Project.css';

function ProjectDetails() {
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();

    const [project, setProject] = useState<ApiProject | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [extractionStatus, setExtractionStatus] = useState<ExtractionStatus | null>(null);
    const [isExtracting, setIsExtracting] = useState(false);
    const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

    function startPolling(projectId: string) {
        if (pollingRef.current) clearInterval(pollingRef.current);
        pollingRef.current = setInterval(async () => {
            try {
                const status = await getExtractionStatus(projectId);
                setExtractionStatus(status);
                if (status.total > 0 && status.completed + status.failed >= status.total) {
                    clearInterval(pollingRef.current!);
                    pollingRef.current = null;
                }
            } catch {
                // Ignore polling errors
            }
        }, 3000);
    }

    const loadProject = useCallback(async (projectId: string) => {
        setIsLoading(true);
        setError(null);
        try {
            const [proj, status] = await Promise.all([
                getProject(projectId),
                getExtractionStatus(projectId).catch(() => null),
            ]);
            setProject(proj);
            setExtractionStatus(status);
            if (status && status.total > 0 && status.completed + status.failed < status.total) {
                startPolling(projectId);
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Failed to load project.');
        } finally {
            setIsLoading(false);
        }
    }, []); // startPolling is stable (doesn't depend on changing state)

    useEffect(() => {
        if (id) {
            void loadProject(id);
        }
        return () => {
            if (pollingRef.current) clearInterval(pollingRef.current);
        };
    }, [id, loadProject]);

    async function handleRunAnalysis() {
        if (!id) return;
        setIsExtracting(true);
        try {
            await triggerExtraction(id);
            const status = await getExtractionStatus(id);
            setExtractionStatus(status);
            startPolling(id);
        } catch (err: unknown) {
            alert(err instanceof Error ? err.message : 'Failed to start extraction.');
        } finally {
            setIsExtracting(false);
        }
    }

    const isExtractionDone = extractionStatus
        ? extractionStatus.total > 0 && extractionStatus.completed + extractionStatus.failed >= extractionStatus.total
        : false;

    const isExtractionPending = extractionStatus
        ? extractionStatus.total === 0 || (extractionStatus.completed + extractionStatus.failed < extractionStatus.total)
        : false;

    if (isLoading) {
        return (
            <div className="dashboard-container">
                <Sidebar />
                <main className="dashboard-main" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⏳</div>
                        Loading project…
                    </div>
                </main>
            </div>
        );
    }

    if (error || !project) {
        return (
            <div className="dashboard-container">
                <Sidebar />
                <main className="dashboard-main" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⚠️</div>
                        <p style={{ color: 'var(--danger, #ef4444)', marginBottom: '1rem' }}>{error ?? 'Project not found.'}</p>
                        <button className="btn-outline-sm" onClick={() => { void navigate('/project'); }}>Back to Projects</button>
                    </div>
                </main>
            </div>
        );
    }

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                {/* Breadcrumb */}
                <div className="project-breadcrumb-row">
                    <div className="breadcrumb-box">
                        <div className="repo-icon"></div>
                        <div>
                            <h2 className="breadcrumb-title">{project.name}</h2>
                            <p className="breadcrumb-repo">
                                <a href={`https://github.com/${project.repo_full_name}`} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>
                                    github.com/{project.repo_full_name}
                                </a>
                            </p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button className="btn-outline-sm" onClick={() => { void navigate('/project'); }}>← All Projects</button>
                    </div>
                </div>

                {/* Main Header Card */}
                <div className="content-card">
                    <div className="card-header-flex">
                        <div>
                            <h1>{project.name}</h1>
                            <div className="meta-tags">
                                <span className="tag-item">GitHub Repository</span>
                                <span className="tag-item">Branch: <strong>{project.branch}</strong></span>
                                <span className={`tag-item ${project.status === 'ACTIVE' ? 'status-active' : ''}`}>
                                    {project.status === 'ACTIVE' ? 'Active' : 'Archived'}
                                </span>
                            </div>
                        </div>
                        <div className="action-group">
                            <button
                                className="btn-outline-sm"
                                onClick={() => { void navigate(`/project/${project.id}/metrics`); }}
                                disabled={!isExtractionDone}
                            >
                                View Metrics
                            </button>
                            <button
                                className="btn-primary-sm"
                                onClick={() => { void handleRunAnalysis(); }}
                                disabled={isExtracting || (isExtractionPending && (extractionStatus?.total ?? 0) > 0)}
                            >
                                {isExtracting ? '⏳ Starting…' : '▶ Run Analysis'}
                            </button>
                        </div>
                    </div>
                </div>

                {/* Extraction Status Banner */}
                {extractionStatus && (
                    <div className="content-card" style={{
                        borderLeft: `4px solid ${isExtractionDone
                            ? (extractionStatus.failed > 0 ? 'var(--warning, #f59e0b)' : 'var(--success, #10b981)')
                            : 'var(--primary, #6366f1)'}`,
                        padding: '1rem 1.5rem',
                    }}>
                        <div className="card-header-flex" style={{ alignItems: 'center' }}>
                            <div>
                                <strong>
                                    {extractionStatus.total === 0
                                        ? '⏳ Extraction queued…'
                                        : isExtractionDone
                                            ? extractionStatus.failed > 0
                                                ? `⚠️ Extraction complete with ${extractionStatus.failed} failed file(s)`
                                                : `✅ Extraction complete — ${extractionStatus.completed} files analyzed`
                                            : `⏳ Extracting metrics… ${extractionStatus.completed + extractionStatus.failed} / ${extractionStatus.total} files`}
                                </strong>
                                {extractionStatus.total > 0 && (
                                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                                        Completed: {extractionStatus.completed} &nbsp;|&nbsp; Failed: {extractionStatus.failed} &nbsp;|&nbsp; Pending: {extractionStatus.pending}
                                    </p>
                                )}
                            </div>
                            {!isExtractionDone && extractionStatus.total > 0 && (
                                <div style={{ minWidth: 140 }}>
                                    <div style={{ background: 'var(--border)', borderRadius: 999, height: 8, overflow: 'hidden' }}>
                                        <div style={{
                                            width: `${Math.round(((extractionStatus.completed + extractionStatus.failed) / extractionStatus.total) * 100)}%`,
                                            height: '100%',
                                            background: 'var(--primary, #6366f1)',
                                            transition: 'width 0.5s',
                                        }} />
                                    </div>
                                    <p style={{ fontSize: '0.75rem', textAlign: 'right', marginTop: '0.2rem', color: 'var(--text-muted)' }}>
                                        {Math.round(((extractionStatus.completed + extractionStatus.failed) / extractionStatus.total) * 100)}%
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Tabs */}
                <ProjectTabs />

                {/* Metric Cards */}
                <div className="metrics-grid">
                    <div className="metric-card">
                        <div className="metric-icon blue">📁</div>
                        <div className="metric-value">{extractionStatus?.total ?? '—'}</div>
                        <div className="metric-label">Files Analyzed</div>
                        <div className="metric-trend neutral">
                            {extractionStatus ? `${extractionStatus.completed} completed` : 'No extraction yet'}
                        </div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">🌿</div>
                        <div className="metric-value">{project.branch}</div>
                        <div className="metric-label">Branch</div>
                        <div className="metric-trend neutral">Tracked branch</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">🔒</div>
                        <div className="metric-value" style={{ fontSize: '0.75rem', wordBreak: 'break-all' }}>
                            {project.last_commit_sha ? project.last_commit_sha.substring(0, 10) + '…' : '—'}
                        </div>
                        <div className="metric-label">Latest Commit SHA</div>
                        <div className="metric-trend neutral">At project creation</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">📅</div>
                        <div className="metric-value" style={{ fontSize: '1rem' }}>
                            {new Date(project.created_at).toLocaleDateString()}
                        </div>
                        <div className="metric-label">Created</div>
                        <div className="metric-trend neutral">Updated {new Date(project.updated_at).toLocaleDateString()}</div>
                    </div>
                </div>

                {/* Charts placeholder */}
                <div className="charts-grid">
                    <div className="content-card">
                        <h3>Code Complexity Trend</h3>
                        <p className="light-text">Available after extraction completes</p>
                        <div className="chart-placeholder dark-bg">
                            {isExtractionDone ? '📊 View metrics in the Metrics tab' : '⏳ Waiting for extraction…'}
                        </div>
                    </div>
                    <div className="content-card">
                        <h3>Code Quality Score</h3>
                        <p className="light-text">Available after extraction completes</p>
                        <div className="chart-placeholder dark-bg">
                            {isExtractionDone ? '📈 View metrics in the Metrics tab' : '⏳ Waiting for extraction…'}
                        </div>
                    </div>
                </div>
            </main>
        </div>
    );
}

export default ProjectDetails;
