import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Outlet, useNavigate, useParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import ProjectTabs from '../../components/Project/ProjectTabs';
import {
    getExtractionStatus,
    getLatestProjectCommit,
    getLatestProjectPredictions,
    getProject,
    getProjectMetrics,
    getProjectWorkflowStatus,
    getSavedRiskAssessment,
    riskAssessProject,
} from '../../services/projectService';
import { getLatestScan, predictProject } from '../../services/scaMlService';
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
    refreshExtractionStatus: () => Promise<void>;
    refreshWorkflowStatus: (expectedCommitSha?: string) => Promise<void>;
};

const ACTIVE_WORKFLOW_STATUSES = new Set<WorkflowStepStatus>(['queued', 'running']);
const AUTO_STARTABLE_STATUSES = new Set<WorkflowStepStatus>(['not_started', 'stale']);
const ANALYSIS_FAILURE_ORDER: DashboardWorkflowStep[] = ['metrics', 'ml', 'sca', 'risk'];
const PROJECT_FAST_POLL_MS = 5000;
const PROJECT_IDLE_POLL_MS = 30000;
const PROJECT_RETRY_BASE_MS = 10000;
const PROJECT_RETRY_MAX_MS = 120000;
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

function isExtractionReady(status?: ExtractionStatus | null): boolean {
    return Boolean(status && status.total > 0 && status.completed > 0 && status.pending === 0);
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
    if (metricsExtractionError) {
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

function hasFailedAnalysisStep(
    workflow: DashboardProjectSummary | null,
    steps: DashboardWorkflowStep[] = ANALYSIS_FAILURE_ORDER,
): boolean {
    if (!workflow) return false;
    return steps.some((step) => workflow.workflow.steps[step]?.status === 'failed');
}

function getProjectRetryDelay(failureCount: number): number {
    const exponent = Math.max(0, failureCount - 1);
    return Math.min(PROJECT_RETRY_BASE_MS * (2 ** exponent), PROJECT_RETRY_MAX_MS);
}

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

        if (hasData && current.status !== 'failed' && current.status !== 'stale') {
            nextSteps[step] = {
                ...current,
                status: 'ready',
                label: 'Ready',
                artifact_available: true,
            };
            return;
        }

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

    const progressSteps: DashboardWorkflowStep[] = ['repository', 'metrics', 'ml', 'sca', 'risk'];
    const readyCount = progressSteps.filter((step) => nextSteps[step]?.status === 'ready').length;
    const hasFailed = progressSteps.some((step) => nextSteps[step]?.status === 'failed');
    const hasStale = progressSteps.some((step) => nextSteps[step]?.status === 'stale');
    const hasRunning = progressSteps.some((step) => nextSteps[step]?.status === 'running' || nextSteps[step]?.status === 'queued');
    const progressPercent = Math.round((readyCount / progressSteps.length) * 100);

    return {
        ...workflow,
        workflow: {
            ...workflow.workflow,
            overall_status: hasFailed
                ? 'failed'
                : hasStale
                    ? 'stale'
                    : readyCount === progressSteps.length
                        ? 'ready'
                        : hasRunning
                            ? 'running'
                            : workflow.workflow.overall_status,
            progress_percent: progressPercent,
            steps: nextSteps,
        },
    };
}

function resetWorkflowForCommit(workflow: DashboardProjectSummary | null, commitSha: string): DashboardProjectSummary | null {
    if (!workflow) return workflow;
    return {
        ...workflow,
        project: {
            ...workflow.project,
            current_commit_sha: commitSha,
        },
        workflow: {
            ...workflow.workflow,
            overall_status: 'running',
            progress_percent: 20,
            next_step: 'metrics',
            next_step_label: 'Metrics',
            steps: {
                ...workflow.workflow.steps,
                metrics: { ...workflow.workflow.steps.metrics, status: 'running', label: 'In progress', artifact_available: false, commit_sha: commitSha, current_commit_sha: commitSha },
                ml: { ...workflow.workflow.steps.ml, status: 'running', label: 'Waiting for metrics', artifact_available: false, commit_sha: commitSha, current_commit_sha: commitSha },
                sca: { ...workflow.workflow.steps.sca, status: 'running', label: 'In progress', artifact_available: false, commit_sha: commitSha, current_commit_sha: commitSha },
                risk: { ...workflow.workflow.steps.risk, status: 'not_started', label: 'Waiting for prerequisites', artifact_available: false, commit_sha: commitSha, current_commit_sha: commitSha },
            },
        },
        artifacts: {
            ...workflow.artifacts,
            latest_sca_scan_id: null,
            latest_risk_assessment_id: null,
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
    const pollingRef = useRef<ReturnType<typeof window.setTimeout> | null>(null);
    const commitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const workflowRefreshInFlightRef = useRef(false);
    const workflowRefreshFailureCountRef = useRef(0);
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

    const refreshExtractionStatus = useCallback(async (): Promise<void> => {
        if (!id) return;
        const status = await getExtractionStatus(id);
        setExtractionStatus(status);
        setProjectEntry(id, { extractionStatus: status });
    }, [id, setProjectEntry]);

    const refreshWorkflowStatus = useCallback(async (expectedCommitSha?: string): Promise<void> => {
        if (!id || workflowRefreshInFlightRef.current) return;
        workflowRefreshInFlightRef.current = true;
        try {
            const [workflow, status] = await Promise.all([
                getProjectWorkflowStatus(id),
                getExtractionStatus(id).catch(() => null),
            ]);
            const expectedSha = expectedCommitSha ?? project?.last_commit_sha;
            if (expectedSha && workflow.project.current_commit_sha && workflow.project.current_commit_sha !== expectedSha) {
                workflowRefreshFailureCountRef.current = 0;
                return;
            }
            setWorkflowStatus(workflow);
            if (status) {
                setExtractionStatus(status);
                setProjectEntry(id, { extractionStatus: status });
            }
            workflowRefreshFailureCountRef.current = 0;
        } catch (err) {
            workflowRefreshFailureCountRef.current += 1;
            throw err;
        } finally {
            workflowRefreshInFlightRef.current = false;
        }
    }, [id, project?.last_commit_sha, setProjectEntry]);

    const startPolling = useCallback((projectId: string) => {
        if (pollingRef.current) window.clearTimeout(pollingRef.current);

        const poll = async (): Promise<void> => {
            try {
                const [workflow, status] = await Promise.all([
                    getProjectWorkflowStatus(projectId),
                    getExtractionStatus(projectId).catch(() => null),
                ]);
                setWorkflowStatus(workflow);
                if (status) {
                    setExtractionStatus(status);
                    setProjectEntry(projectId, { extractionStatus: status });
                }
                workflowRefreshFailureCountRef.current = 0;
                const displayedWorkflow = applyDataReadySteps(workflow, getProjectEntry(projectId));
                const overallStatus = displayedWorkflow?.workflow.overall_status ?? workflow?.workflow.overall_status;
                if (overallStatus === 'ready' || overallStatus === 'failed' || hasFailedAnalysisStep(displayedWorkflow)) {
                    pollingRef.current = null;
                    return;
                }
                pollingRef.current = window.setTimeout(() => void poll(), PROJECT_FAST_POLL_MS);
            } catch {
                workflowRefreshFailureCountRef.current += 1;
                pollingRef.current = window.setTimeout(
                    () => void poll(),
                    getProjectRetryDelay(workflowRefreshFailureCountRef.current),
                );
            }
        };

        pollingRef.current = window.setTimeout(() => void poll(), PROJECT_FAST_POLL_MS);
    }, [getProjectEntry, setProjectEntry]);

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
            const overallStatus = workflow?.workflow.overall_status;
            if (overallStatus && overallStatus !== 'ready' && overallStatus !== 'failed') {
                startPolling(projectId);
            }
        } catch (err: unknown) {
            setError(getApiErrorMessage(err, 'Failed to load project.', 'project'));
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
            if (polling) window.clearTimeout(polling);
            if (commit) clearTimeout(commit);
        };
    }, [id, loadProject]);

    useEffect(() => {
        if (displayedWorkflowStatus?.workflow.overall_status !== 'failed' && !hasFailedAnalysisStep(displayedWorkflowStatus)) {
            return;
        }

        if (pollingRef.current) {
            window.clearTimeout(pollingRef.current);
            pollingRef.current = null;
        }
    }, [displayedWorkflowStatus]);

    useEffect(() => {
        if (!id) return;
        if (displayedWorkflowStatus?.workflow.overall_status === 'failed' || hasFailedAnalysisStep(displayedWorkflowStatus)) {
            return;
        }

        let isActive = true;

        const clearPollTimer = (): void => {
            if (pollingRef.current) {
                window.clearTimeout(pollingRef.current);
                pollingRef.current = null;
            }
        };

        const scheduleNextPoll = (delayMs: number): void => {
            clearPollTimer();
            pollingRef.current = window.setTimeout(() => {
                void poll();
            }, delayMs);
        };

        const poll = async (): Promise<void> => {
            try {
                await refreshWorkflowStatus();
                if (!isActive) return;
                scheduleNextPoll(hasActiveWorkflowStatus(displayedWorkflowStatus) ? PROJECT_FAST_POLL_MS : PROJECT_IDLE_POLL_MS);
            } catch {
                if (!isActive) return;
                scheduleNextPoll(getProjectRetryDelay(workflowRefreshFailureCountRef.current));
            }
        };

        scheduleNextPoll(hasActiveWorkflowStatus(displayedWorkflowStatus) ? PROJECT_FAST_POLL_MS : PROJECT_IDLE_POLL_MS);

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'visible') {
                clearPollTimer();
                void poll();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        return () => {
            isActive = false;
            clearPollTimer();
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }, [displayedWorkflowStatus, id, refreshWorkflowStatus]);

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
            .then((metrics) => {
                setProjectEntry(id, { metrics });
            })
            .finally(() => {
                metricsHydrationInFlightRef.current.delete(hydrationKey);
                setOptimisticStep('metrics', null);
            });
    }, [id, projectEntry, setOptimisticStep, setProjectEntry, workflowStatus]);

    useEffect(() => {
        if (!id || !workflowStatus) return;
        const scaStep = workflowStatus.workflow.steps.sca;
        const scanId = workflowStatus.artifacts.latest_sca_scan_id ?? scaStep.artifact_id;
        const commitKey = workflowStatus.project.current_commit_sha ?? scaStep.commit_sha ?? 'unknown';
        const hydrationKey = `${id}:${scanId ?? 'latest'}:${commitKey}`;
        const now = Date.now();

        if (scaStep.status !== 'ready' || hasScaDisplayData(projectEntry) || scaHydrationInFlightRef.current.has(hydrationKey)) {
            if (hasScaDisplayData(projectEntry)) {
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
                setProjectEntry(id, {
                    scaScanId: latestScanId,
                    scaStatus: scan.status,
                    scaScan: scan,
                });
            })
            .finally(() => {
                scaHydrationInFlightRef.current.delete(hydrationKey);
                setOptimisticStep('sca', null);
            });
    }, [id, projectEntry, setOptimisticStep, setProjectEntry, workflowStatus]);

    useEffect(() => {
        if (!id || !workflowStatus) return;
        const { steps } = workflowStatus.workflow;
        const commitKey = workflowStatus.project.current_commit_sha ?? steps.metrics.commit_sha ?? 'unknown';
        const runKey = `${id}:${commitKey}`;
        const metricsReady = steps.metrics.status === 'ready'
            || isExtractionReady(projectEntry?.extractionStatus ?? extractionStatus);

        if (
            metricsReady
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
    }, [extractionStatus, id, projectEntry, refreshWorkflowStatus, setOptimisticStep, setProjectEntry, workflowStatus]);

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
                    setProjectEntry(id, {
                        riskAssessment,
                        riskAssessmentStatus: 'completed',
                        riskAssessmentError: null,
                    });
                })
                .catch((err: unknown) => {
                    const message = getApiErrorMessage(err, 'Failed to run risk assessment.', 'risk');
                    setProjectEntry(id, { riskAssessmentStatus: 'error', riskAssessmentError: message });
                })
                .finally(() => {
                    autoRiskInFlightRef.current.delete(runKey);
                    void refreshWorkflowStatus().catch(() => {});
                    setOptimisticStep('risk', null);
                });
        }
    }, [id, projectEntry, refreshWorkflowStatus, setOptimisticStep, setProjectEntry, workflowStatus]);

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
            const oldCommitSha = project.last_commit_sha;
            const latest = await getLatestProjectCommit(id);
            const hasNew = latest.commit_sha !== oldCommitSha;
            if (hasNew) {
                clearProjectEntry(id);
                clearProjectFlowArtifacts(id);
                autoMlInFlightRef.current.clear();
                autoRiskInFlightRef.current.clear();
                mlHydrationInFlightRef.current.clear();
                riskHydrationInFlightRef.current.clear();
                metricsHydrationInFlightRef.current.clear();
                scaHydrationInFlightRef.current.clear();
                scaHydrationRetryAtRef.current = {};
                setProject((current) => current ? { ...current, last_commit_sha: latest.commit_sha } : current);
                setExtractionStatus(null);
                setWorkflowStatus((current) => resetWorkflowForCommit(current, latest.commit_sha));
                setOptimisticSteps({
                    metrics: 'running',
                    ml: 'running',
                    sca: 'running',
                    risk: 'not_started',
                });
                setProjectEntry(id, {
                    metrics: null,
                    extractionStatus: null,
                    mlPrediction: null,
                    mlModelInfo: null,
                    scaScanId: null,
                    scaStatus: null,
                    scaScan: null,
                    riskAssessment: null,
                    riskAssessmentStatus: 'idle',
                    riskAssessmentError: null,
                });
                void refreshWorkflowStatus(latest.commit_sha).catch(() => {});
                window.setTimeout(() => void refreshWorkflowStatus(latest.commit_sha).catch(() => {}), 1500);
                startPolling(id);
            }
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
                        refreshExtractionStatus,
                        refreshWorkflowStatus,
                    } satisfies ProjectOutletContext}
                />
            </main>
        </div>
    );
}

export default ProjectLayout;
