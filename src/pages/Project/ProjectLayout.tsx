import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useNavigate, useParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import ProjectTabs from '../../components/Project/ProjectTabs';
import {
    getLatestProjectCommit,
    getLatestProjectPredictions,
    getProject,
    getProjectMetrics,
    getProjectWorkflowStatus,
    getSavedRiskAssessment,
    riskAssessProject,
} from '../../services/projectService';
import { getLatestScan, predictProject } from '../../services/scaMlService';
import { openDashboardSocket } from '../../services/dashboardSocket';
import { getApiErrorMessage } from '../../services/apiClient';
import type { ApiProject, DashboardProjectSummary, DashboardStepStatus, DashboardWorkflowStep, ExtractionStatus, MlPredictionResponse, WorkflowStepStatus } from '../../types';
import { useProjectFlow, type ProjectFlowEntry } from '../../context/ProjectFlowContext';
import { isScaScanDisplayReady } from '../../utils/scaReadiness';
import { clearProjectFlowArtifacts } from '../../utils/projectFlowCache';
import { getAnalysisFailureMessage, isEmptyRepositoryAnalysisFailure } from '../../utils/analysisFailures';
import Loading from '../../components/common/Loading';

import './Project.css';

export type ProjectOutletContext = {
    project: ApiProject;
    extractionStatus: ExtractionStatus | null;
    workflowStatus: DashboardProjectSummary | null;
    refreshWorkflowStatus: () => Promise<void>;
};

const AUTO_STARTABLE_STATUSES = new Set<WorkflowStepStatus>(['not_started', 'stale']);
const ANALYSIS_FAILURE_ORDER: DashboardWorkflowStep[] = ['metrics', 'ml', 'sca', 'risk'];
const OFFLINE_REFRESH_MS = 10000;
const RETRY_MS = 5000;
type OptimisticWorkflowSteps = Partial<Record<DashboardWorkflowStep, WorkflowStepStatus>>;

function applyOptimisticSteps(
    workflow: DashboardProjectSummary | null,
    optimisticSteps: OptimisticWorkflowSteps,
): DashboardProjectSummary | null {
    if (!workflow || Object.keys(optimisticSteps).length === 0) return workflow;
    const nextSteps = { ...workflow.workflow.steps };
    Object.entries(optimisticSteps).forEach(([step, status]) => {
        if (!status) return;
        const key = step as DashboardWorkflowStep;
        if (nextSteps[key]?.status === 'failed') return;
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

function hasMetricsData(entry?: ProjectFlowEntry | null): boolean {
    return Boolean(entry?.metrics && entry.metrics.length > 0);
}

function hasMlPredictionData(entry?: ProjectFlowEntry | null): boolean {
    return Boolean(entry?.mlPrediction?.predictions && entry.mlPrediction.predictions.length > 0);
}

function hasScaDisplayData(entry?: ProjectFlowEntry | null): boolean {
    return isScaScanDisplayReady(entry?.scaScan);
}

function hasRiskAssessmentData(entry?: ProjectFlowEntry | null): boolean {
    return Boolean(entry?.riskAssessment?.project_summary || Array.isArray(entry?.riskAssessment?.file_results));
}

function getStepFailureText(step?: DashboardStepStatus | null): string | null {
    if (!step || step.status !== 'failed') return null;
    return step.error_message ?? step.label ?? null;
}

function getMetricsExtractionError(entry?: ProjectFlowEntry | null): string | null {
    const failedExtractionRow = entry?.metrics?.find((metric) => (
        metric.status === 'FAILED'
        && (
            metric.file_path === '__extraction_error__'
            || isEmptyRepositoryAnalysisFailure(metric.error_message)
        )
        && Boolean(metric.error_message)
    ));

    return failedExtractionRow?.error_message ?? null;
}

function markStepFailed(
    steps: DashboardProjectSummary['workflow']['steps'],
    step: DashboardWorkflowStep,
    message: string,
): void {
    const current = steps[step];
    if (!current) return;

    steps[step] = {
        ...current,
        status: 'failed',
        label: current.status === 'failed' ? current.label : 'Failed',
        error_message: current.error_message ?? message,
        artifact_available: false,
    };
}

function applyWorkflowFailureCascade(
    steps: DashboardProjectSummary['workflow']['steps'],
    entry?: ProjectFlowEntry | null,
): void {
    const metricsExtractionError = getMetricsExtractionError(entry);
    if (metricsExtractionError && steps.metrics.status === 'failed') {
        const message = getAnalysisFailureMessage(
            'Metrics extraction failed because no supported source files were found.',
            metricsExtractionError,
        );
        markStepFailed(steps, 'metrics', message);
    }

    const failedIndex = ANALYSIS_FAILURE_ORDER.findIndex((step) => steps[step]?.status === 'failed');
    if (failedIndex === -1) return;

    const failedStep = ANALYSIS_FAILURE_ORDER[failedIndex];
    if (!failedStep) return;

    const failedMessage = getAnalysisFailureMessage(
        'Analysis could not continue because an earlier step failed.',
        getStepFailureText(steps[failedStep]),
        metricsExtractionError,
    );

    ANALYSIS_FAILURE_ORDER.slice(failedIndex + 1).forEach((step) => {
        markStepFailed(steps, step, failedMessage);
    });
}

function toExtractionStatus(workflow: DashboardProjectSummary): ExtractionStatus {
    const total = workflow.summary.total_files ?? 0;
    const completed = workflow.summary.metrics_files_completed ?? 0;
    const failed = workflow.summary.metrics_files_failed ?? 0;
    return {
        project_id: workflow.project.id,
        total,
        completed,
        failed,
        pending: Math.max(0, total - completed - failed),
    };
}

/** The server decides each step's status. A ready step shows as loading until its results arrive here. */
function applyDataReadySteps(
    workflow: DashboardProjectSummary | null,
    entry?: ProjectFlowEntry | null,
): DashboardProjectSummary | null {
    if (!workflow) return workflow;

    const nextSteps = { ...workflow.workflow.steps };
    const dataChecks: Array<[DashboardWorkflowStep, boolean]> = [
        ['metrics', hasMetricsData(entry)],
        ['ml', hasMlPredictionData(entry)],
        ['sca', hasScaDisplayData(entry)],
        ['risk', hasRiskAssessmentData(entry)],
    ];

    dataChecks.forEach(([step, hasData]) => {
        const current = nextSteps[step];
        if (!current) return;

        if (current.status === 'ready' && !hasData) {
            nextSteps[step] = {
                ...current,
                status: 'running',
                label: 'Loading results',
                artifact_available: false,
            };
        }
    });

    applyWorkflowFailureCascade(nextSteps, entry);

    const hasFailed = ANALYSIS_FAILURE_ORDER.some((step) => nextSteps[step]?.status === 'failed');

    return {
        ...workflow,
        workflow: {
            ...workflow.workflow,
            overall_status: hasFailed ? 'failed' : workflow.workflow.overall_status,
            steps: nextSteps,
        },
    };
}

function ProjectLayout() {
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();
    const { cache, getProjectEntry, setProjectEntry, clearProjectEntry } = useProjectFlow();

    const [project, setProject] = useState<ApiProject | null>(null);
    const [extractionStatus, setExtractionStatus] = useState<ExtractionStatus | null>(null);
    const [workflowStatus, setWorkflowStatus] = useState<DashboardProjectSummary | null>(null);
    const [optimisticSteps, setOptimisticSteps] = useState<OptimisticWorkflowSteps>({});
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isCheckingCommits, setIsCheckingCommits] = useState(false);
    const [commitNotification, setCommitNotification] = useState<{ type: 'new' | 'uptodate' | 'error'; message: string } | null>(null);
    const [isOffline, setIsOffline] = useState(false);
    const isLiveRef = useRef(false);
    const liveMessageCountRef = useRef(0);
    const commitShaRef = useRef<string | null>(null);
    const retryTimerRef = useRef<number | undefined>(undefined);
    const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const autoMlInFlightRef = useRef<Set<string>>(new Set());
    const autoRiskInFlightRef = useRef<Set<string>>(new Set());
    const mlHydrationInFlightRef = useRef<Set<string>>(new Set());
    const riskHydrationInFlightRef = useRef<Set<string>>(new Set());
    const metricsHydrationInFlightRef = useRef<Set<string>>(new Set());
    const scaHydrationInFlightRef = useRef<Set<string>>(new Set());
    const scaHydrationRetryAtRef = useRef<Record<string, number>>({});
    const projectEntry = id ? cache[id] ?? null : null;

    const displayedWorkflowStatus = useMemo(
        () => applyDataReadySteps(applyOptimisticSteps(workflowStatus, optimisticSteps), projectEntry),
        [optimisticSteps, projectEntry, workflowStatus],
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

    const receiveWorkflow = useCallback((workflow: DashboardProjectSummary): void => {
        const projectId = workflow.project.id;
        const commitSha = workflow.project.current_commit_sha;
        if (commitSha && commitShaRef.current !== commitSha) {
            commitShaRef.current = commitSha;
            if (getProjectEntry(projectId)?.commitSha !== commitSha) {
                // Cached results belong to another commit.
                clearProjectEntry(projectId);
                clearProjectFlowArtifacts(projectId);
                setProjectEntry(projectId, { commitSha });
                autoMlInFlightRef.current.clear();
                autoRiskInFlightRef.current.clear();
                scaHydrationRetryAtRef.current = {};
                setOptimisticSteps({});
            }
            setProject((current) => current ? { ...current, last_commit_sha: commitSha } : current);
        }
        const status = toExtractionStatus(workflow);
        setExtractionStatus(status);
        setProjectEntry(projectId, {
            extractionStatus: status,
            // A new extraction replaces the cached rows.
            ...(workflow.workflow.steps.metrics.status === 'running' ? { metrics: null } : {}),
        });
        setWorkflowStatus(workflow);
    }, [clearProjectEntry, getProjectEntry, setProjectEntry]);

    const refreshWorkflowStatus = useCallback(async (): Promise<void> => {
        if (!id) return;
        const liveMessagesAtStart = liveMessageCountRef.current;
        const workflow = await getProjectWorkflowStatus(id);
        // A live message that arrived meanwhile is newer than this response.
        if (liveMessageCountRef.current === liveMessagesAtStart) receiveWorkflow(workflow);
    }, [id, receiveWorkflow]);

    /** Saves results unless the project has moved to another commit since they were requested. */
    const saveResults = useCallback((projectId: string, commitSha: string, patch: ProjectFlowEntry): void => {
        if (commitShaRef.current === commitSha) setProjectEntry(projectId, patch);
    }, [setProjectEntry]);

    /** Receiving the status again makes the effects below retry what is missing. */
    const retryLater = useCallback((): void => {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = window.setTimeout(() => {
            refreshWorkflowStatus().catch(() => {});
        }, RETRY_MS);
    }, [refreshWorkflowStatus]);

    const loadProject = useCallback(async (projectId: string) => {
        setIsLoading(true);
        setError(null);
        try {
            const [proj] = await Promise.all([
                getProject(projectId),
                refreshWorkflowStatus().catch(() => {}),
            ]);
            setProject({ ...proj, last_commit_sha: commitShaRef.current ?? proj.last_commit_sha });
        } catch (err: unknown) {
            setError(getApiErrorMessage(err, 'Failed to load project.', 'project'));
        } finally {
            setIsLoading(false);
        }
    }, [refreshWorkflowStatus]);

    useEffect(() => {
        commitShaRef.current = null;
        setWorkflowStatus(null);
        setOptimisticSteps({});
        if (id) {
            void loadProject(id);
        }
        return () => {
            const commit = commitTimerRef.current;
            if (commit) clearTimeout(commit);
            window.clearTimeout(retryTimerRef.current);
        };
    }, [id, loadProject]);

    useEffect(() => {
        if (!id) return;
        const receive = (workflow: DashboardProjectSummary): void => {
            liveMessageCountRef.current += 1;
            receiveWorkflow(workflow);
        };
        return openDashboardSocket({
            onSnapshot: (projects) => {
                isLiveRef.current = true;
                setIsOffline(false);
                projects.forEach(receive);
            },
            onProjectUpdated: receive,
            onProjectDeleted: () => setError('This project was deleted.'),
            onDisconnected: () => {
                isLiveRef.current = false;
                setIsOffline(true);
            },
        }, id);
    }, [id, receiveWorkflow]);

    // Live updates replace polling; this only runs while the live connection is down.
    useEffect(() => {
        if (!isOffline) return;
        const timer = window.setInterval(() => {
            refreshWorkflowStatus().catch(() => {});
        }, OFFLINE_REFRESH_MS);
        return () => window.clearInterval(timer);
    }, [isOffline, refreshWorkflowStatus]);

    useEffect(() => {
        if (!id || !workflowStatus) return;
        const metricsStep = workflowStatus.workflow.steps.metrics;
        const commitKey = workflowStatus.project.current_commit_sha ?? metricsStep.commit_sha ?? 'unknown';
        const hydrationKey = `${id}:${commitKey}`;

        if (metricsStep.status !== 'ready' || hasMetricsData(projectEntry) || metricsHydrationInFlightRef.current.has(hydrationKey)) {
            if (hasMetricsData(projectEntry)) {
                setOptimisticStep('metrics', null);
            }
            return;
        }

        metricsHydrationInFlightRef.current.add(hydrationKey);
        setOptimisticStep('metrics', 'running');
        void getProjectMetrics(id)
            .then((metrics) => saveResults(id, commitKey, { metrics }))
            .catch(retryLater)
            .finally(() => {
                metricsHydrationInFlightRef.current.delete(hydrationKey);
                setOptimisticStep('metrics', null);
            });
    }, [id, projectEntry, retryLater, saveResults, setOptimisticStep, workflowStatus]);

    useEffect(() => {
        if (!id || !workflowStatus) return;
        const scaStep = workflowStatus.workflow.steps.sca;
        const scanId = workflowStatus.artifacts.latest_sca_scan_id ?? scaStep.artifact_id;
        const commitKey = workflowStatus.project.current_commit_sha ?? scaStep.commit_sha ?? 'unknown';
        const hydrationKey = `${id}:${scanId ?? 'latest'}:${commitKey}`;
        const now = Date.now();
        const hasCurrentScan = hasScaDisplayData(projectEntry) && (!scanId || projectEntry?.scaScanId === scanId);

        if (scaStep.status !== 'ready' || hasCurrentScan || scaHydrationInFlightRef.current.has(hydrationKey)) {
            if (hasCurrentScan) {
                setOptimisticStep('sca', null);
            }
            return;
        }

        if ((scaHydrationRetryAtRef.current[hydrationKey] ?? 0) > now) return;

        scaHydrationRetryAtRef.current[hydrationKey] = now + 3000;
        scaHydrationInFlightRef.current.add(hydrationKey);
        setOptimisticStep('sca', 'running');
        void getLatestScan(id)
            .then((scan) => {
                if (!scan) return;
                const latestScanId = scan.scan_id ?? scan.id ?? scanId ?? null;
                saveResults(id, commitKey, {
                    scaScanId: latestScanId,
                    scaStatus: scan.status,
                    scaScan: scan,
                });
            })
            .catch(retryLater)
            .finally(() => {
                scaHydrationInFlightRef.current.delete(hydrationKey);
                setOptimisticStep('sca', null);
            });
    }, [id, projectEntry, retryLater, saveResults, setOptimisticStep, workflowStatus]);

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
                    saveResults(id, commitKey, { mlPrediction: prediction });
                    if (!isLiveRef.current) refreshWorkflowStatus().catch(() => {});
                })
                .catch(() => {
                    // The server reports a failed run as part of the step status.
                    autoMlInFlightRef.current.delete(runKey);
                    retryLater();
                })
                .finally(() => setOptimisticStep('ml', null));
        }
    }, [id, refreshWorkflowStatus, retryLater, saveResults, setOptimisticStep, setProjectEntry, workflowStatus]);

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
                saveResults(id, commitKey, {
                    mlPrediction: latest.predictions.length > 0 ? prediction : null,
                    mlModelInfo: latest.model_info,
                });
            })
            .catch(retryLater)
            .finally(() => {
                mlHydrationInFlightRef.current.delete(hydrationKey);
                setOptimisticStep('ml', null);
            });
    }, [getProjectEntry, id, retryLater, saveResults, setOptimisticStep, workflowStatus]);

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
            && hasMetricsData(projectEntry)
            && hasMlPredictionData(projectEntry)
            && hasScaDisplayData(projectEntry)
            && AUTO_STARTABLE_STATUSES.has(steps.risk.status)
            && scanId
            && !autoRiskInFlightRef.current.has(runKey)
        ) {
            autoRiskInFlightRef.current.add(runKey);
            setOptimisticStep('risk', 'running');
            setProjectEntry(id, { riskAssessment: null, riskAssessmentStatus: 'running', riskAssessmentError: null });
            void riskAssessProject(id, scanId)
                .then((riskAssessment) => {
                    saveResults(id, commitKey, {
                        riskAssessment,
                        riskAssessmentStatus: 'completed',
                        riskAssessmentError: null,
                    });
                    if (!isLiveRef.current) refreshWorkflowStatus().catch(() => {});
                })
                .catch((err: unknown) => {
                    const message = getApiErrorMessage(err, 'Failed to run risk assessment.', 'risk');
                    saveResults(id, commitKey, { riskAssessmentStatus: 'error', riskAssessmentError: message });
                    autoRiskInFlightRef.current.delete(runKey);
                    retryLater();
                })
                .finally(() => setOptimisticStep('risk', null));
        }
    }, [id, projectEntry, refreshWorkflowStatus, retryLater, saveResults, setOptimisticStep, setProjectEntry, workflowStatus]);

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
                saveResults(id, commitKey, {
                    riskAssessment,
                    riskAssessmentStatus: 'completed',
                    riskAssessmentError: null,
                });
            })
            .catch(retryLater)
            .finally(() => {
                riskHydrationInFlightRef.current.delete(hydrationKey);
                setOptimisticStep('risk', null);
            });
    }, [getProjectEntry, id, retryLater, saveResults, setOptimisticStep, workflowStatus]);


    async function handleCheckNewCommits() {
        if (!id || !project) return;
        setIsCheckingCommits(true);
        if (commitTimerRef.current) clearTimeout(commitTimerRef.current);
        try {
            const oldCommitSha = project.last_commit_sha;
            const latest = await getLatestProjectCommit(id);
            const hasNew = latest.commit_sha !== oldCommitSha;
            if (hasNew) await refreshWorkflowStatus().catch(() => {});
            setCommitNotification(
                hasNew
                    ? {
                          type: 'new',
                          message: `New commits detected on branch "${project.branch}". Full analysis restarted for ${latest.commit_sha.slice(0, 7)}.`,
                      }
                    : {
                          type: 'uptodate',
                          message: `Branch "${project.branch}" is up to date. No new commits since last analysis.`,
                      },
            );
        } catch (err: unknown) {
            setCommitNotification({ type: 'error', message: getApiErrorMessage(err, 'Could not fetch latest commit. Check your connection and try again.', 'github') });
        } finally {
            setIsCheckingCommits(false);
            commitTimerRef.current = setTimeout(() => setCommitNotification(null), 8000);
        }
    }

    if (isLoading) {
        return (
            <div className="dashboard-container">
                <Sidebar />
                <main className="dashboard-main" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
                    <Loading message="Loading project…" fullscreen={false} />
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
                    key={project.last_commit_sha}
                    context={{
                        project,
                        extractionStatus,
                        workflowStatus: displayedWorkflowStatus,
                        refreshWorkflowStatus,
                    } satisfies ProjectOutletContext}
                />
            </main>
        </div>
    );
}

export default ProjectLayout;
