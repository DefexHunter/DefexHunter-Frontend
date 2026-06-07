import { useEffect, useRef, useState } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import {
    getExtractionStatus,
    getLatestProjectCommit,
    getProject,
    getProjectMetrics,
    getProjectModuleStatus,
    getSavedRiskAssessment,
} from '../../services/projectService';
import { ApiRequestError, getLatestScan, getModelInfo, getScaScan, predictProject } from '../../services/scaMlService';
import type { ProjectAnalysisStatusResponse, ScaStatus } from '../../types';
import type { ExtractionStatus } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import {
    clearCachedScaScanId,
    getCachedMlStatus,
    getCachedScaScanId,
    type PipelineProcessStatus,
    writeCachedMlStatus,
} from '../../utils/projectFlowCache';
import { isScaScanDisplayReady } from '../../utils/scaReadiness';
import './ProjectTabs.css'; // We'll create a specific CSS file or use inline styles if simpler, but specific is better for "professional"

type TabProcessStatus = PipelineProcessStatus;
type ProcessKey = 'metrics' | 'ml' | 'sca';

type ProcessStatusMap = {
    metrics: TabProcessStatus;
    ml: TabProcessStatus;
    sca: TabProcessStatus;
};

type ProcessProgressMap = {
    repository: number;
    metrics: number;
    ml: number;
    sca: number;
};

type BackendReadyMap = {
    metrics: boolean;
    ml: boolean;
    sca: boolean;
    analysis: boolean;
};

const SCAN_RUNNING_STATUSES = new Set<ScaStatus>([
    'queued',
    'fetching',
    'detecting',
    'analyzing',
    'parsing',
    'enriching',
    'running',
]);

const SCA_PROGRESS_BY_STATUS: Record<ScaStatus, number> = {
    queued: 10,
    fetching: 25,
    detecting: 40,
    analyzing: 60,
    parsing: 75,
    enriching: 90,
    running: 65,
    completed: 100,
    failed: 100,
};

function toPercent(value: number): number {
    return Math.max(0, Math.min(100, Math.round(value)));
}

function isExtractionComplete(status?: ExtractionStatus | null): boolean {
    return Boolean(status
        && status.total > 0
        && (status.pending === 0 || status.completed + status.failed >= status.total));
}

function toTabStatus(status?: ProjectAnalysisStatusResponse | null): TabProcessStatus {
    if (!status) return 'running';
    if (status.status === 'Ready') return 'finished';
    if (status.status === 'Failed') return 'error';
    if (status.status === 'Not Started') return 'pending';
    return 'running';
}

function isStatusCurrent(status: ProjectAnalysisStatusResponse | null, latestCommitSha: string | null): boolean {
    if (!status) return false;
    if (!latestCommitSha) return true;
    return status.commit_sha === latestCommitSha;
}

type TabItem = {
    label: string;
    path: string;
    exact?: boolean;
    processKey?: ProcessKey;
    status: TabProcessStatus;
    disabled?: boolean;
};

function ProjectTabs() {
    const navigate = useNavigate();
    const location = useLocation();
    const { id } = useParams(); // Get project ID from URL
    const projectId = id || 'ecommerce'; // Default fallback if needed
    const isAnalysisResultRoute = location.pathname.includes('/analysis-result');
    const { getProjectEntry, setProjectEntry } = useProjectFlow();
    const cachedEntry = id ? getProjectEntry(id) : null;
    const mlPredictionInFlightRef = useRef<Set<string>>(new Set());
    const metricsFetchInFlightRef = useRef<Set<string>>(new Set());
    const riskFetchInFlightRef = useRef<Set<string>>(new Set());

    // ── Derive initial state from context (instant, no flicker) ──
    const cachedExtraction = cachedEntry?.extractionStatus ?? null;
    const cachedScaStatus = cachedEntry?.scaStatus ?? null;
    const cachedMlPrediction = cachedEntry?.mlPrediction ?? null;
    const cachedRiskStatus = cachedEntry?.riskAssessmentStatus ?? null;
    const cachedMetrics = cachedEntry?.metrics ?? null;
    const cachedScaScan = cachedEntry?.scaScan ?? null;
    const cachedRiskAssessment = cachedEntry?.riskAssessment ?? null;

    const initialMetrics = ((): { status: TabProcessStatus; progress: number } => {
        if (!cachedExtraction) return { status: 'running', progress: 0 };
        if (cachedExtraction.total > 0 && cachedExtraction.pending === 0) return { status: 'finished', progress: 100 };
        if (cachedExtraction.total > 0) return { status: 'running', progress: toPercent(((cachedExtraction.completed + cachedExtraction.failed) / cachedExtraction.total) * 100) };
        return { status: 'running', progress: 0 };
    })();

    const initialSca = ((): { status: TabProcessStatus; progress: number } => {
        if (!cachedScaStatus) return { status: 'running', progress: 0 };
        if (SCAN_RUNNING_STATUSES.has(cachedScaStatus)) return { status: 'running', progress: SCA_PROGRESS_BY_STATUS[cachedScaStatus] ?? 0 };
        if (cachedScaStatus === 'failed') return { status: 'error', progress: 100 };
        if (!isScaScanDisplayReady(cachedScaScan)) return { status: 'running', progress: 95 };
        return { status: 'finished', progress: SCA_PROGRESS_BY_STATUS[cachedScaStatus] ?? 100 };
    })();

    const initialMl = ((): TabProcessStatus => {
        if (cachedMlPrediction != null) return 'finished';
        if (initialMetrics.status !== 'finished') return 'pending';
        const cachedStatus = getCachedMlStatus(id ?? '');
        return cachedStatus === 'pending' ? 'running' : cachedStatus;
    })();

    const [processStatuses, setProcessStatuses] = useState<ProcessStatusMap>({
        metrics: initialMetrics.status,
        ml: initialMl,
        sca: initialSca.status,
    });
    const [analysisStatus, setAnalysisStatus] = useState<TabProcessStatus>(
        cachedRiskStatus === 'completed' && cachedEntry?.riskAssessment ? 'finished' : 'pending',
    );
    const [backendReady, setBackendReady] = useState<BackendReadyMap>({
        metrics: false,
        ml: false,
        sca: false,
        analysis: false,
    });
    const [isRepositoryReady, setIsRepositoryReady] = useState(cachedEntry != null);
    const [processProgress, setProcessProgress] = useState<ProcessProgressMap>({
        repository: cachedEntry != null ? 100 : 0,
        metrics: initialMetrics.progress,
        ml: initialMl === 'finished' ? 100 : initialMl === 'running' ? 60 : 0,
        sca: initialSca.progress,
    });

    useEffect(() => {
        if (!id) return;

        let mounted = true;
        const loadRepositoryStep = async (): Promise<void> => {
            try {
                await getProject(id);
                if (!mounted) return;
                setIsRepositoryReady(true);
                setProcessProgress((prev) => ({ ...prev, repository: 100 }));
            } catch {
                if (!mounted) return;
                setIsRepositoryReady(false);
                setProcessProgress((prev) => ({ ...prev, repository: 0 }));
            }
        };

        void loadRepositoryStep();
        return () => {
            mounted = false;
        };
    }, [id]);

    useEffect(() => {
        if (!id) return;

        let active = true;

        const loadStatuses = async (): Promise<void> => {
            let nextMetrics: TabProcessStatus = 'running';
            let nextMl: TabProcessStatus = getCachedMlStatus(id);
            let nextSca: TabProcessStatus = 'running';
            let nextAnalysis: TabProcessStatus = 'pending';
            let nextMetricsProgress = 0;
            let nextScaProgress = 0;
            let extractionStatus: ExtractionStatus | null = null;
            let nextScaStatus: ScaStatus | null = getProjectEntry(id)?.scaStatus ?? null;
            let metricsReadyForDisplay = (getProjectEntry(id)?.metrics?.length ?? 0) > 0;
            let mlReadyForDisplay = Boolean(getProjectEntry(id)?.mlPrediction?.predictions?.length);
            let scaReadyForDisplay = isScaScanDisplayReady(getProjectEntry(id)?.scaScan);
            let riskReadyForDisplay = Boolean(getProjectEntry(id)?.riskAssessment && getProjectEntry(id)?.riskAssessmentStatus === 'completed');
            const [
                latestCommit,
                metricsModuleStatus,
                mlModuleStatus,
                scaModuleStatus,
                analysisModuleStatus,
                extractionStatusResult,
            ] = await Promise.all([
                getLatestProjectCommit(id).catch(() => null),
                getProjectModuleStatus(id, 'metrics').catch(() => null),
                getProjectModuleStatus(id, 'ml').catch(() => null),
                getProjectModuleStatus(id, 'sca').catch(() => null),
                getProjectModuleStatus(id, 'analysis').catch(() => null),
                getExtractionStatus(id).catch(() => null),
            ]);
            const latestCommitSha = latestCommit?.commit_sha ?? null;
            const metricsStatusCurrent = isStatusCurrent(metricsModuleStatus, latestCommitSha);
            const mlStatusCurrent = isStatusCurrent(mlModuleStatus, latestCommitSha);
            const scaStatusCurrent = isStatusCurrent(scaModuleStatus, latestCommitSha);
            const analysisStatusCurrent = isStatusCurrent(analysisModuleStatus, latestCommitSha);
            const nextBackendReady: BackendReadyMap = {
                metrics: metricsModuleStatus?.status === 'Ready' && metricsStatusCurrent,
                ml: mlModuleStatus?.status === 'Ready' && mlStatusCurrent,
                sca: scaModuleStatus?.status === 'Ready' && scaStatusCurrent,
                analysis: analysisModuleStatus?.status === 'Ready' && analysisStatusCurrent,
            };
            nextMetrics = toTabStatus(metricsModuleStatus);
            nextMl = toTabStatus(mlModuleStatus);
            nextSca = toTabStatus(scaModuleStatus);
            nextAnalysis = toTabStatus(analysisModuleStatus);
            const applyScaStatus = (status: ScaStatus | null) => {
                if (!status) return;
                if (SCAN_RUNNING_STATUSES.has(status)) {
                    nextSca = 'running';
                } else if (status === 'failed') {
                    nextSca = 'error';
                } else {
                    nextSca = 'finished';
                }
                nextScaProgress = SCA_PROGRESS_BY_STATUS[status] ?? 0;
            };

            if (extractionStatusResult) {
                extractionStatus = extractionStatusResult;
                if (extractionStatusResult.total > 0 && extractionStatusResult.pending === 0) {
                    nextMetricsProgress = 100;
                } else if (extractionStatusResult.total > 0 && extractionStatusResult.pending > 0) {
                    nextMetricsProgress = toPercent(((extractionStatusResult.completed + extractionStatusResult.failed) / extractionStatusResult.total) * 100);
                }
            } else if (!metricsModuleStatus) {
                nextMetrics = 'error';
                nextMetricsProgress = 0;
            }

            if (
                !metricsReadyForDisplay
                && !metricsFetchInFlightRef.current.has(id)
            ) {
                metricsFetchInFlightRef.current.add(id);
                try {
                    const metricsRows = await getProjectMetrics(id);
                    metricsReadyForDisplay = metricsRows.length > 0;
                    if (active) {
                        setProjectEntry(id, { metrics: metricsRows });
                    }
                } catch {
                    metricsReadyForDisplay = false;
                } finally {
                    metricsFetchInFlightRef.current.delete(id);
                }
            }

            if (metricsReadyForDisplay) {
                nextMetrics = 'finished';
                nextMetricsProgress = 100;
            }

            if (!metricsReadyForDisplay) {
                nextMl = 'pending';
            } else if (mlModuleStatus?.status === 'Failed') {
                nextMl = 'error';
            } else if (nextMl === 'pending' || !nextBackendReady.ml) {
                nextMl = 'running';
            }

            // Check ML from context
            const currentEntry = getProjectEntry(id);
            if (currentEntry?.mlPrediction != null) {
                mlReadyForDisplay = Array.isArray(currentEntry.mlPrediction.predictions);
                nextMl = 'finished';
            }

            if (
                metricsReadyForDisplay
                && !currentEntry?.mlPrediction
                && nextMl !== 'error'
                && !mlPredictionInFlightRef.current.has(id)
            ) {
                mlPredictionInFlightRef.current.add(id);
                nextMl = 'running';
                writeCachedMlStatus(id, 'running');
                setProjectEntry(id, { mlPrediction: null });
                try {
                    const [model, prediction] = await Promise.all([
                        getModelInfo().catch(() => null),
                        predictProject(id),
                    ]);
                    writeCachedMlStatus(id, 'finished');
                    mlReadyForDisplay = Array.isArray(prediction.predictions);
                    if (active) setProjectEntry(id, {
                        mlModelInfo: model ?? null,
                        mlPrediction: prediction,
                    });
                    nextMl = mlReadyForDisplay ? 'finished' : 'running';
                } catch {
                    writeCachedMlStatus(id, 'error');
                    if (active) setProjectEntry(id, { mlPrediction: null });
                    nextMl = 'error';
                    mlReadyForDisplay = false;
                } finally {
                    mlPredictionInFlightRef.current.delete(id);
                }
            }

            const scanId = getCachedScaScanId(id) ?? currentEntry?.scaScanId ?? null;
            if ((scanId || scaModuleStatus?.status === 'Ready') && !isAnalysisResultRoute) {
                try {
                    const scan = scanId ? await getScaScan(scanId) : await getLatestScan(id);
                    if (scan) {
                        const resolvedScanId = scan.scan_id ?? scan.id ?? scanId;
                        nextScaStatus = scan.status;
                        applyScaStatus(scan.status);
                        if (isScaScanDisplayReady(scan)) {
                            nextBackendReady.sca = true;
                            scaReadyForDisplay = true;
                        } else if (scan.status === 'completed') {
                            nextSca = 'running';
                            nextScaProgress = 95;
                        }
                        setProjectEntry(id, {
                            scaScanId: resolvedScanId ?? null,
                            scaStatus: scan.status,
                            scaScan: scan,
                        });
                    }
                } catch (err: unknown) {
                    if (err instanceof ApiRequestError && err.status === 404) {
                        clearCachedScaScanId(id);
                        nextScaStatus = null;
                    } else {
                        nextSca = 'error';
                    }
                    nextScaProgress = 0;
                }
            } else {
                applyScaStatus(nextScaStatus);
            }

            if (
                nextBackendReady.analysis
                && !currentEntry?.riskAssessment
                && !riskFetchInFlightRef.current.has(id)
            ) {
                riskFetchInFlightRef.current.add(id);
                try {
                    const risk = await getSavedRiskAssessment(id, scanId);
                    if (active) {
                        setProjectEntry(id, {
                            riskAssessment: risk,
                            riskAssessmentStatus: 'completed',
                            riskAssessmentError: null,
                        });
                    }
                    nextAnalysis = 'finished';
                    riskReadyForDisplay = true;
                } catch {
                    nextAnalysis = 'error';
                    riskReadyForDisplay = false;
                } finally {
                    riskFetchInFlightRef.current.delete(id);
                }
            }

            const nextReadyForDisplay: BackendReadyMap = {
                metrics: metricsReadyForDisplay,
                ml: mlReadyForDisplay,
                sca: scaReadyForDisplay,
                analysis: riskReadyForDisplay,
            };
            const nextMlProgress = nextReadyForDisplay.ml ? 100 : nextMl === 'running' ? 60 : 0;
            if (!nextReadyForDisplay.metrics && nextMetrics === 'finished') {
                nextMetrics = 'running';
            }
            if (!nextReadyForDisplay.ml && nextMl === 'finished') {
                nextMl = 'running';
            }
            if (!nextReadyForDisplay.sca && nextSca === 'finished') {
                nextSca = 'running';
            }
            if (!nextReadyForDisplay.analysis && nextAnalysis === 'finished') {
                nextAnalysis = 'running';
            }

            if (!active) return;
            if (extractionStatus || scanId) {
                setProjectEntry(id, {
                    extractionStatus,
                    scaScanId: scanId ?? null,
                    scaStatus: nextScaStatus,
                });
            }
            setProcessStatuses({
                metrics: nextMetrics === 'pending' ? 'running' : nextMetrics,
                ml: nextMl,
                sca: nextSca === 'pending' ? 'running' : nextSca,
            });
            setAnalysisStatus(nextAnalysis);
            setBackendReady(nextReadyForDisplay);
            setProcessProgress({
                repository: isRepositoryReady ? 100 : 0,
                metrics: nextReadyForDisplay.metrics ? 100 : nextMetricsProgress,
                ml: nextMlProgress,
                sca: nextReadyForDisplay.sca ? 100 : nextScaProgress,
            });
        };

        void loadStatuses();
        const intervalId = setInterval(() => {
            void loadStatuses();
        }, 5000);

        return () => {
            active = false;
            clearInterval(intervalId);
        };
    }, [id, isRepositoryReady, isAnalysisResultRoute, getProjectEntry, setProjectEntry]);


    const isMetricsExtractionDone = cachedEntry?.extractionStatus
        ? isExtractionComplete(cachedEntry.extractionStatus)
        : processProgress.metrics >= 100;
    const isMetricsDone = backendReady.metrics && isMetricsExtractionDone && (cachedMetrics?.length ?? 0) > 0;
    const isMlDone = backendReady.ml && Boolean(cachedMlPrediction && Array.isArray(cachedMlPrediction.predictions));
    const hasRenderableCompletedSca = cachedScaStatus === 'completed' && isScaScanDisplayReady(cachedScaScan);
    const isScaDone = hasRenderableCompletedSca && (backendReady.sca || cachedScaScan?.status === 'completed');
    const isRiskDone = cachedRiskStatus === 'completed' && Boolean(cachedRiskAssessment);
    const riskStatus: TabProcessStatus = cachedRiskStatus === 'running'
        ? 'running'
        : cachedRiskStatus === 'error'
            ? 'error'
            : isRiskDone
                ? 'finished'
                : 'pending';
    const areAnalysisPrerequisitesDone = isRepositoryReady && isMetricsDone && isMlDone && isScaDone;
    const analysisResultStatus: TabProcessStatus = !areAnalysisPrerequisitesDone
        ? 'pending'
        : isRiskDone
            ? 'finished'
            : analysisStatus === 'error' || riskStatus === 'error'
                ? 'error'
                : 'running';

    // Define tabs with their labels and target paths
    const tabs: TabItem[] = [
        {
            label: 'Repository',
            path: `/project/${projectId}`,
            exact: true,
            status: isRepositoryReady ? 'finished' : 'running',
        },
        {
            label: 'Metrics',
            path: `/project/${projectId}/metrics`,
            processKey: 'metrics' as ProcessKey,
            status: isMetricsDone ? 'finished' : processStatuses.metrics === 'error' ? 'error' : 'running',
        },
        {
            label: 'ML Predictions',
            path: `/project/${projectId}/predictions`,
            processKey: 'ml' as ProcessKey,
            status: !isMetricsDone ? 'pending' : isMlDone ? 'finished' : processStatuses.ml === 'error' ? 'error' : 'running',
        },
        {
            label: 'Static Analysis',
            path: `/project/${projectId}/static-analysis`,
            processKey: 'sca' as ProcessKey,
            status: isScaDone ? 'finished' : processStatuses.sca === 'error' ? 'error' : 'running',
        },
        {
            label: 'Analysis Result',
            path: `/project/${projectId}/analysis-result`,
            status: analysisResultStatus,
            disabled: !areAnalysisPrerequisitesDone,
        },
    ];

    const overallStages = [isRepositoryReady, isMetricsDone, isMlDone, isScaDone, isRiskDone];
    const completedStages = overallStages.filter(Boolean).length;
    const overallProgress = toPercent((completedStages / overallStages.length) * 100);

    const isActive = (path: string, exact: boolean = false) => {
        if (exact) {
            return location.pathname === path;
        }
        return location.pathname.startsWith(path);
    };

    const getStatusLabel = (status: TabProcessStatus): string => {
        if (status === 'finished') return 'Ready';
        if (status === 'running') return 'In progress';
        if (status === 'error') return 'Error';
        return 'Pending';
    };

    return (
        <div className="project-tabs-container">
            <div className="nav-tabs-scroll">
                {tabs.map((tab) => (
                    <button
                        key={tab.path}
                        className={`nav-tab ${isActive(tab.path, tab.exact) ? 'active' : ''} status-${tab.status}`}
                        onClick={() => {
                            if (tab.disabled) return;
                            void navigate(tab.path);
                        }}
                        disabled={tab.disabled}
                        aria-disabled={tab.disabled}
                        title={tab.disabled ? 'Complete Metrics, ML Predictions, and Static Analysis to unlock.' : getStatusLabel(tab.status)}
                    >
                        <span className={`nav-tab-status-dot ${tab.status}`} aria-hidden="true" />
                        <span className="nav-tab-label">{tab.label}</span>
                        <span className={`nav-tab-status-text ${tab.status}`}>{getStatusLabel(tab.status)}</span>
                    </button>
                ))}
            </div>
            {id && (
                <div className="pipeline-progress-section">
                    <div className="pipeline-progress-track" aria-label="Analysis progress pipeline">
                        <div className="pipeline-progress-fill" style={{ width: `${overallProgress}%` }} />
                    </div>
                </div>
            )}
        </div>
    );
}

export default ProjectTabs;
