import { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import ProjectTabs from '../../components/Project/ProjectTabs';
import { getProject, getExtractionStatus, startProjectAnalysis } from '../../services/projectService';
import type { ApiProject, ExtractionStatus } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import './Project.css';

function ProjectDetails() {
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();
    const { getProjectEntry, setProjectEntry } = useProjectFlow();

    const [project, setProject] = useState<ApiProject | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [extractionStatus, setExtractionStatus] = useState<ExtractionStatus | null>(null);
    const [isExtracting, setIsExtracting] = useState(false);
    const [shouldNotifyOnFinish, setShouldNotifyOnFinish] = useState(false);
    const [completionNotification, setCompletionNotification] = useState<string | null>(null);
    const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const notificationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
            if (notificationTimerRef.current) clearTimeout(notificationTimerRef.current);
        };
    }, [id, loadProject]);

    useEffect(() => {
        if (!shouldNotifyOnFinish || !extractionStatus) return;

        const done = extractionStatus.total > 0 && extractionStatus.completed + extractionStatus.failed >= extractionStatus.total;
        if (!done) return;

        const message = extractionStatus.failed > 0
            ? `Analysis finished with ${extractionStatus.failed} failed file(s).`
            : `Analysis finished successfully: ${extractionStatus.completed} files analyzed.`;

        setCompletionNotification(message);
        setShouldNotifyOnFinish(false);

        if (notificationTimerRef.current) clearTimeout(notificationTimerRef.current);
        notificationTimerRef.current = setTimeout(() => {
            setCompletionNotification(null);
        }, 5000);
    }, [extractionStatus, shouldNotifyOnFinish]);

    async function handleRunAnalysis() {
        if (!id) return;
        setIsExtracting(true);
        setShouldNotifyOnFinish(true);
        try {
            const result = await startProjectAnalysis(id);

            // Store the SCA scan_id in the shared context so the
            // Static Analysis tab can pick it up without starting a duplicate scan.
            if (result.scan_id) {
                setProjectEntry(id, {
                    scaScanId: result.scan_id,
                    scaStatus: 'queued',
                    scaScan: null,
                });
            }

            const status = await getExtractionStatus(id);
            setExtractionStatus(status);
            startPolling(id);
        } catch (err: unknown) {
            setShouldNotifyOnFinish(false);
            alert(err instanceof Error ? err.message : 'Failed to start analysis.');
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
                        <button className="btn-outline-sm" onClick={() => { void navigate('/project'); }}>← All Projects</button>
                    </div>
                </div>

                {completionNotification && (
                    <div style={{
                        position: 'fixed',
                        top: 20,
                        right: 20,
                        zIndex: 1000,
                        maxWidth: 420,
                        background: 'var(--bg-card)',
                        color: 'var(--text-main)',
                        border: '1px solid var(--border)',
                        borderLeft: '4px solid var(--success, #10b981)',
                        borderRadius: 10,
                        padding: '0.8rem 1rem',
                        boxShadow: 'var(--shadow-card)',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                            <strong style={{ flex: 1 }}>✅ {completionNotification}</strong>
                            <button
                                className="btn-outline-sm"
                                style={{ padding: '0.2rem 0.5rem' }}
                                onClick={() => setCompletionNotification(null)}
                            >
                                Close
                            </button>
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

            </main>
        </div>
    );
}

export default ProjectDetails;
