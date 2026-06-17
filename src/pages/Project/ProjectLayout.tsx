import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useNavigate, useParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import ProjectTabs from '../../components/Project/ProjectTabs';
import {
    getExtractionStatus,
    getLatestProjectCommit,
    getLatestProjectPredictions,
    getProject,
    getProjectWorkflowStatus,
    getSavedRiskAssessment,
    riskAssessProject,
} from '../../services/projectService';
import { predictProject } from '../../services/scaMlService';
import type { ApiProject, DashboardProjectSummary, DashboardWorkflowStep, ExtractionStatus, MlPredictionResponse, WorkflowStepStatus } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';

import './Project.css';

export type ProjectOutletContext = {
    project: ApiProject;
    extractionStatus: ExtractionStatus | null;
    workflowStatus: DashboardProjectSummary | null;
    refreshExtractionStatus: () => Promise<void>;
    refreshWorkflowStatus: () => Promise<void>;
};

const ACTIVE_WORKFLOW_STATUSES = new Set<WorkflowStepStatus>(['queued', 'running']);
const AUTO_STARTABLE_STATUSES = new Set<WorkflowStepStatus>(['not_started', 'stale']);
type OptimisticWorkflowSteps = Partial<Record<DashboardWorkflowStep, WorkflowStepStatus>>;

function hasActiveWorkflowStatus(workflow: DashboardProjectSummary | null): boolean {
    if (!workflow) return false;
    if (ACTIVE_WORKFLOW_STATUSES.has(workflow.workflow.overall_status)) return true;
    return Object.values(workflow.workflow.steps).some((step) => ACTIVE_WORKFLOW_STATUSES.has(step.status));
}

function applyOptimisticSteps(
    workflow: DashboardProjectSummary | null,
    optimisticSteps: OptimisticWorkflowSteps,
): DashboardProjectSummary | null {
    if (!workflow || Object.keys(optimisticSteps).length === 0) return workflow;
    const nextSteps = { ...workflow.workflow.steps };
    Object.entries(optimisticSteps).forEach(([step, status]) => {
        if (!status) return;
        const key = step as DashboardWorkflowStep;
        nextSteps[key] = {
            ...nextSteps[key],
            status,
            label: status === 'running' ? 'In progress' : nextSteps[key].label,
        };
    });
    return {
        ...workflow,
        workflow: {
            ...workflow.workflow,
            overall_status: 'running',
            steps: nextSteps,
        },
    };
}

function ProjectLayout() {
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();
    const { getProjectEntry, setProjectEntry } = useProjectFlow();

    const [project, setProject] = useState<ApiProject | null>(null);
    const [extractionStatus, setExtractionStatus] = useState<ExtractionStatus | null>(null);
    const [workflowStatus, setWorkflowStatus] = useState<DashboardProjectSummary | null>(null);
    const [optimisticSteps, setOptimisticSteps] = useState<OptimisticWorkflowSteps>({});
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isCheckingCommits, setIsCheckingCommits] = useState(false);
    const [commitNotification, setCommitNotification] = useState<{ type: 'new' | 'uptodate' | 'error'; message: string } | null>(null);
    const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const autoMlInFlightRef = useRef<Set<string>>(new Set());
    const autoRiskInFlightRef = useRef<Set<string>>(new Set());
    const mlHydrationInFlightRef = useRef<Set<string>>(new Set());
    const riskHydrationInFlightRef = useRef<Set<string>>(new Set());

    const displayedWorkflowStatus = useMemo(
        () => applyOptimisticSteps(workflowStatus, optimisticSteps),
        [optimisticSteps, workflowStatus],
    );

    const setOptimisticStep = useCallback((step: DashboardWorkflowStep, status: WorkflowStepStatus | null) => {
        setOptimisticSteps((current) => {
            const next = { ...current };
            if (status) {
                next[step] = status;
            } else {
                delete next[step];
            }
            return next;
        });
    }, []);

    const refreshExtractionStatus = useCallback(async (): Promise<void> => {
        if (!id) return;
        const status = await getExtractionStatus(id);
        setExtractionStatus(status);
        setProjectEntry(id, { extractionStatus: status });
    }, [id, setProjectEntry]);

    const refreshWorkflowStatus = useCallback(async (): Promise<void> => {
        if (!id) return;
        const [workflow, status] = await Promise.all([
            getProjectWorkflowStatus(id),
            getExtractionStatus(id).catch(() => null),
        ]);
        setWorkflowStatus(workflow);
        if (status) {
            setExtractionStatus(status);
            setProjectEntry(id, { extractionStatus: status });
        }
    }, [id, setProjectEntry]);

    const startPolling = useCallback((projectId: string) => {
        if (pollingRef.current) clearInterval(pollingRef.current);
        pollingRef.current = setInterval(async () => {
            try {
                const status = await getExtractionStatus(projectId);
                setExtractionStatus(status);
                setProjectEntry(projectId, { extractionStatus: status });
                if (status.total > 0 && status.completed + status.failed >= status.total) {
                    clearInterval(pollingRef.current);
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
            const [proj, status, workflow] = await Promise.all([
                getProject(projectId),
                getExtractionStatus(projectId).catch(() => null),
                getProjectWorkflowStatus(projectId).catch(() => null),
            ]);
            setProject(proj);
            setExtractionStatus(status);
            setWorkflowStatus(workflow);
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
            const polling = pollingRef.current;
            const commit = commitTimerRef.current;
            if (polling) clearInterval(polling);
            if (commit) clearTimeout(commit);
        };
    }, [id, loadProject]);

    useEffect(() => {
        if (!id) return;
        const intervalMs = hasActiveWorkflowStatus(displayedWorkflowStatus) ? 5000 : 30000;
        const intervalId = window.setInterval(() => {
            void refreshWorkflowStatus().catch(() => {
                // The project content remains usable with the last known workflow state.
            });
        }, intervalMs);

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                void refreshWorkflowStatus().catch(() => {});
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => {
            window.clearInterval(intervalId);
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [displayedWorkflowStatus, id, refreshWorkflowStatus]);

    useEffect(() => {
        if (!id || !workflowStatus) return;
        const { steps } = workflowStatus.workflow;
        const commitKey = workflowStatus.project.current_commit_sha ?? steps.metrics.commit_sha ?? 'unknown';
        const runKey = `${id}:${commitKey}`;

        if (
            steps.metrics.status === 'ready'
            && AUTO_STARTABLE_STATUSES.has(steps.ml.status)
            && !autoMlInFlightRef.current.has(runKey)
        ) {
            autoMlInFlightRef.current.add(runKey);
            setOptimisticStep('ml', 'running');
            setProjectEntry(id, { mlPrediction: null });
            void predictProject(id)
                .then((prediction) => {
                    setProjectEntry(id, { mlPrediction: prediction });
                })
                .catch(() => {
                    // Workflow status polling will expose backend failure details.
                })
                .finally(() => {
                    autoMlInFlightRef.current.delete(runKey);
                    void refreshWorkflowStatus().catch(() => {});
                    setOptimisticStep('ml', null);
                });
        }
    }, [id, refreshWorkflowStatus, setOptimisticStep, setProjectEntry, workflowStatus]);

    useEffect(() => {
        if (!id || !workflowStatus) return;
        const mlStep = workflowStatus.workflow.steps.ml;
        const currentEntry = getProjectEntry(id);
        const hasPredictionRows = Boolean(currentEntry?.mlPrediction?.predictions?.length);
        const commitKey = workflowStatus.project.current_commit_sha ?? mlStep.commit_sha ?? 'unknown';
        const hydrationKey = `${id}:${commitKey}`;

        if (mlStep.status !== 'ready' || hasPredictionRows || mlHydrationInFlightRef.current.has(hydrationKey)) {
            if (hasPredictionRows) {
                setOptimisticStep('ml', null);
            }
            return;
        }

        mlHydrationInFlightRef.current.add(hydrationKey);
        setOptimisticStep('ml', 'running');
        void getLatestProjectPredictions(id)
            .then((latest) => {
                const prediction: MlPredictionResponse = {
                    project_id: latest.project_id,
                    total_files: latest.summary.total_files,
                    defective_files: latest.summary.defective_files,
                    defect_ratio: latest.summary.defect_ratio,
                    predictions: latest.predictions,
                };
                setProjectEntry(id, {
                    mlPrediction: latest.predictions.length > 0 ? prediction : null,
                    mlModelInfo: latest.model_info,
                });
            })
            .finally(() => {
                mlHydrationInFlightRef.current.delete(hydrationKey);
                setOptimisticStep('ml', null);
            });
    }, [getProjectEntry, id, setOptimisticStep, setProjectEntry, workflowStatus]);

    useEffect(() => {
        if (!id || !workflowStatus) return;
        const { artifacts, workflow } = workflowStatus;
        const { steps } = workflow;
        const scanId = artifacts.latest_sca_scan_id ?? steps.sca.artifact_id;
        const commitKey = workflowStatus.project.current_commit_sha ?? steps.risk.current_commit_sha ?? 'unknown';
        const runKey = `${id}:${scanId ?? 'no-scan'}:${commitKey}`;

        if (
            steps.metrics.status === 'ready'
            && steps.ml.status === 'ready'
            && steps.sca.status === 'ready'
            && AUTO_STARTABLE_STATUSES.has(steps.risk.status)
            && scanId
            && !autoRiskInFlightRef.current.has(runKey)
        ) {
            autoRiskInFlightRef.current.add(runKey);
            setOptimisticStep('risk', 'running');
            setProjectEntry(id, { riskAssessment: null, riskAssessmentStatus: 'running', riskAssessmentError: null });
            void riskAssessProject(id, scanId)
                .then((riskAssessment) => {
                    setProjectEntry(id, {
                        riskAssessment,
                        riskAssessmentStatus: 'completed',
                        riskAssessmentError: null,
                    });
                })
                .catch((err: unknown) => {
                    const message = err instanceof Error ? err.message : 'Failed to run risk assessment.';
                    setProjectEntry(id, { riskAssessmentStatus: 'error', riskAssessmentError: message });
                })
                .finally(() => {
                    autoRiskInFlightRef.current.delete(runKey);
                    void refreshWorkflowStatus().catch(() => {});
                    setOptimisticStep('risk', null);
                });
        }
    }, [id, refreshWorkflowStatus, setOptimisticStep, setProjectEntry, workflowStatus]);

    useEffect(() => {
        if (!id || !workflowStatus) return;
        const { artifacts, workflow } = workflowStatus;
        const riskStep = workflow.steps.risk;
        const currentEntry = getProjectEntry(id);
        const hasRiskData = Boolean(currentEntry?.riskAssessment?.file_results);
        const scanId = artifacts.latest_sca_scan_id ?? workflow.steps.sca.artifact_id;
        const commitKey = workflowStatus.project.current_commit_sha ?? riskStep.commit_sha ?? 'unknown';
        const hydrationKey = `${id}:${scanId ?? 'no-scan'}:${commitKey}`;

        if (riskStep.status !== 'ready' || hasRiskData || !scanId || riskHydrationInFlightRef.current.has(hydrationKey)) {
            if (hasRiskData) {
                setOptimisticStep('risk', null);
            }
            return;
        }

        riskHydrationInFlightRef.current.add(hydrationKey);
        setOptimisticStep('risk', 'running');
        void getSavedRiskAssessment(id, scanId)
            .then((riskAssessment) => {
                setProjectEntry(id, {
                    riskAssessment,
                    riskAssessmentStatus: 'completed',
                    riskAssessmentError: null,
                });
            })
            .finally(() => {
                riskHydrationInFlightRef.current.delete(hydrationKey);
                setOptimisticStep('risk', null);
            });
    }, [getProjectEntry, id, setOptimisticStep, setProjectEntry, workflowStatus]);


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
                        <div className="repo-icon" aria-hidden="true">
                            <span>GH</span>
                        </div>
                        <div className="breadcrumb-main">
                            <h2 className="breadcrumb-title">{project.name}</h2>
                            <div className="breadcrumb-meta-row">
                                <a
                                    className="repository-link"
                                    href={`https://github.com/${project.repo_full_name}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                >
                                    github.com/{project.repo_full_name}
                                </a>
                                <span className="repository-chip">Branch: {project.branch}</span>
                                {project.last_commit_sha && (
                                    <span className="repository-chip mono">Commit: {project.last_commit_sha.slice(0, 7)}</span>
                                )}
                            </div>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button
                            className="btn-outline-sm"
                            onClick={() => { void handleCheckNewCommits(); }}
                            disabled={isCheckingCommits}
                        >
                            {isCheckingCommits ? 'Checking…' : 'Check for New Commits'}
                        </button>
                        <button className="btn-outline-sm" onClick={() => { void navigate('/project'); }}>← All Projects</button>
                    </div>
                </div>



                {commitNotification && (
                    <div className={`commit-toast ${commitNotification.type}`}>
                        <div className="commit-toast-content">
                            <span className="commit-toast-icon">
                                {commitNotification.type === 'new' ? '🆕' : commitNotification.type === 'uptodate' ? '✅' : '⚠️'}
                            </span>
                            <span className="commit-toast-message">{commitNotification.message}</span>
                            <button
                                className="btn-outline-sm"
                                style={{ padding: '0.2rem 0.5rem' }}
                                onClick={() => setCommitNotification(null)}
                            >
                                Close
                            </button>
                        </div>
                    </div>
                )}

                <ProjectTabs workflowStatus={displayedWorkflowStatus} />
                <Outlet
                    context={{
                        project,
                        extractionStatus,
                        workflowStatus: displayedWorkflowStatus,
                        refreshExtractionStatus,
                        refreshWorkflowStatus,
                    } satisfies ProjectOutletContext}
                />
            </main>
        </div>
    );
}

export default ProjectLayout;
