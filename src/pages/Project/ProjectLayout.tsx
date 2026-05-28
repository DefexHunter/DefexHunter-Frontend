import { useCallback, useEffect, useRef, useState } from 'react';
import { Outlet, useNavigate, useParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import ProjectTabs from '../../components/Project/ProjectTabs';
import { getExtractionStatus, getLatestProjectCommit, getProject, startProjectAnalysis } from '../../services/projectService';
import type { ApiProject, ExtractionStatus } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import { saveCachedScaScanId } from '../../utils/projectFlowCache';
import './Project.css';

export type ProjectOutletContext = {
    project: ApiProject;
    extractionStatus: ExtractionStatus | null;
    refreshExtractionStatus: () => Promise<void>;
};

function ProjectLayout() {
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();
    const { setProjectEntry } = useProjectFlow();

    const [project, setProject] = useState<ApiProject | null>(null);
    const [extractionStatus, setExtractionStatus] = useState<ExtractionStatus | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isExtracting, setIsExtracting] = useState(false);
    const [shouldNotifyOnFinish, setShouldNotifyOnFinish] = useState(false);
    const [completionNotification, setCompletionNotification] = useState<string | null>(null);
    const [isCheckingCommits, setIsCheckingCommits] = useState(false);
    const [commitNotification, setCommitNotification] = useState<{ type: 'new' | 'uptodate' | 'error'; message: string } | null>(null);
    const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const notificationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const refreshExtractionStatus = useCallback(async (): Promise<void> => {
        if (!id) return;
        const status = await getExtractionStatus(id);
        setExtractionStatus(status);
        setProjectEntry(id, { extractionStatus: status });
    }, [id, setProjectEntry]);

    const startPolling = useCallback((projectId: string) => {
        if (pollingRef.current) clearInterval(pollingRef.current);
        pollingRef.current = setInterval(async () => {
            try {
                const status = await getExtractionStatus(projectId);
                setExtractionStatus(status);
                setProjectEntry(projectId, { extractionStatus: status });
                if (status.total > 0 && status.completed + status.failed >= status.total) {
                    clearInterval(pollingRef.current!);
                    pollingRef.current = null;
                }
            } catch {
                // Keep polling best-effort.
            }
        }, 3000);
    }, [setProjectEntry]);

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
            setProjectEntry(projectId, { extractionStatus: status });
            if (status && status.total > 0 && status.completed + status.failed < status.total) {
                startPolling(projectId);
            }
        } catch (err: unknown) {
            setError(err instanceof Error ? err.message : 'Failed to load project.');
        } finally {
            setIsLoading(false);
        }
    }, [setProjectEntry, startPolling]);

    useEffect(() => {
        if (id) {
            void loadProject(id);
        }
        return () => {
            if (pollingRef.current) clearInterval(pollingRef.current);
            if (notificationTimerRef.current) clearTimeout(notificationTimerRef.current);
            if (commitTimerRef.current) clearTimeout(commitTimerRef.current);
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
            if (result.scan_id) {
                saveCachedScaScanId(id, result.scan_id);
                setProjectEntry(id, {
                    scaScanId: result.scan_id,
                    scaStatus: 'queued',
                    scaScan: null,
                });
            }

            await refreshExtractionStatus();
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

    async function handleCheckNewCommits() {
        if (!id || !project) return;
        setIsCheckingCommits(true);
        if (commitTimerRef.current) clearTimeout(commitTimerRef.current);
        try {
            const latest = await getLatestProjectCommit(id);
            const hasNew = latest.commit_sha !== project.last_commit_sha;
            setCommitNotification(
                hasNew
                    ? {
                          type: 'new',
                          message: `New commits detected on branch "${project.branch}". Latest: ${latest.commit_sha.slice(0, 7)} (tracked: ${project.last_commit_sha.slice(0, 7)}).`,
                      }
                    : {
                          type: 'uptodate',
                          message: `Branch "${project.branch}" is up to date. No new commits since last analysis.`,
                      },
            );
        } catch {
            setCommitNotification({ type: 'error', message: 'Could not fetch latest commit. Check your connection and try again.' });
        } finally {
            setIsCheckingCommits(false);
            commitTimerRef.current = setTimeout(() => setCommitNotification(null), 8000);
        }
    }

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
                <div className="project-breadcrumb-row">
                    <div className="breadcrumb-box">
                        <div className="repo-icon" />
                        <div>
                            <h2 className="breadcrumb-title">{project.name}</h2>
                            <p className="breadcrumb-repo">
                                <a href={`https://github.com/${project.repo_full_name}`} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>
                                    github.com/{project.repo_full_name}
                                </a>
                                <> &bull; Branch: <strong>{project.branch}</strong></>
                            </p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button
                            className="btn-outline-sm"
                            onClick={() => { void handleCheckNewCommits(); }}
                            disabled={isCheckingCommits}
                        >
                            {isCheckingCommits ? '⏳ Checking…' : '🔄 Check for New Commits'}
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

                {commitNotification && (
                    <div style={{
                        position: 'fixed',
                        top: completionNotification ? 90 : 20,
                        right: 20,
                        zIndex: 1000,
                        maxWidth: 440,
                        background: 'var(--bg-card)',
                        color: 'var(--text-main)',
                        border: '1px solid var(--border)',
                        borderLeft: `4px solid ${
                            commitNotification.type === 'new'
                                ? 'var(--warning, #f59e0b)'
                                : commitNotification.type === 'uptodate'
                                ? 'var(--success, #10b981)'
                                : 'var(--danger, #ef4444)'
                        }`,
                        borderRadius: 10,
                        padding: '0.8rem 1rem',
                        boxShadow: 'var(--shadow-card)',
                    }}>
                        <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
                            <span style={{ fontSize: '1.1rem' }}>
                                {commitNotification.type === 'new' ? '🆕' : commitNotification.type === 'uptodate' ? '✅' : '⚠️'}
                            </span>
                            <span style={{ flex: 1, fontSize: '0.85rem', lineHeight: 1.5 }}>{commitNotification.message}</span>
                            <button
                                className="btn-outline-sm"
                                style={{ padding: '0.2rem 0.5rem', flexShrink: 0 }}
                                onClick={() => setCommitNotification(null)}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                )}

                <ProjectTabs />
                <Outlet context={{ project, extractionStatus, refreshExtractionStatus } satisfies ProjectOutletContext} />
            </main>
        </div>
    );
}

export default ProjectLayout;
