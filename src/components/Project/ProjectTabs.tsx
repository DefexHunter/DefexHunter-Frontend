import { useEffect, useState } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { getExtractionStatus, getProject } from '../../services/projectService';
import { ApiRequestError, getScaScan } from '../../services/scaMlService';
import type { ScaStatus } from '../../types';
import type { ExtractionStatus } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import './ProjectTabs.css'; // We'll create a specific CSS file or use inline styles if simpler, but specific is better for "professional"

type TabProcessStatus = 'pending' | 'running' | 'finished';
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

type CachedScanEntry = {
    scanId: string;
    updatedAt: number;
};

type CachedScanMap = Record<string, CachedScanEntry>;

type CachedMlEntry = {
    status: TabProcessStatus;
    updatedAt: number;
};

type CachedMlMap = Record<string, CachedMlEntry>;

const SCA_SCAN_CACHE_KEY = 'defexhunter:sca:last-scan:v1';
const ML_STATUS_CACHE_KEY = 'defexhunter:ml:last-status:v1';
const SCA_SCAN_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7;
const ML_STATUS_RUNNING_TTL_MS = 1000 * 60 * 20;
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

function readJsonCache<T>(key: string): T | null {
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        return JSON.parse(raw) as T;
    } catch {
        return null;
    }
}

function writeJsonCache<T>(key: string, value: T): void {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch {
        // Storage is best-effort for UI status hints.
    }
}

function getCachedScanId(projectId: string): string | null {
    const cache = readJsonCache<CachedScanMap>(SCA_SCAN_CACHE_KEY);
    if (!cache) return null;
    const entry = cache[projectId];
    if (!entry) return null;

    if (Date.now() - entry.updatedAt > SCA_SCAN_CACHE_TTL_MS) {
        delete cache[projectId];
        writeJsonCache(SCA_SCAN_CACHE_KEY, cache);
        return null;
    }

    return entry.scanId;
}

function clearCachedScanId(projectId: string): void {
    const cache = readJsonCache<CachedScanMap>(SCA_SCAN_CACHE_KEY);
    if (!cache || !cache[projectId]) return;
    delete cache[projectId];
    writeJsonCache(SCA_SCAN_CACHE_KEY, cache);
}

function getCachedMlStatus(projectId: string): TabProcessStatus {
    const cache = readJsonCache<CachedMlMap>(ML_STATUS_CACHE_KEY);
    if (!cache) return 'pending';

    const entry = cache[projectId];
    if (!entry) return 'pending';

    if (entry.status === 'running' && Date.now() - entry.updatedAt > ML_STATUS_RUNNING_TTL_MS) {
        return 'pending';
    }

    return entry.status;
}

type TabItem = {
    label: string;
    path: string;
    exact?: boolean;
    processKey?: ProcessKey;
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

    // ── Derive initial state from context (instant, no flicker) ──
    const cachedExtraction = cachedEntry?.extractionStatus ?? null;
    const cachedScaStatus = cachedEntry?.scaStatus ?? null;
    const cachedMlPrediction = cachedEntry?.mlPrediction ?? null;
    const cachedRiskStatus = cachedEntry?.riskAssessmentStatus ?? null;

    const initialMetrics = ((): { status: TabProcessStatus; progress: number } => {
        if (!cachedExtraction) return { status: 'pending', progress: 0 };
        if (cachedExtraction.total > 0 && cachedExtraction.pending === 0) return { status: 'finished', progress: 100 };
        if (cachedExtraction.total > 0) return { status: 'running', progress: toPercent(((cachedExtraction.completed + cachedExtraction.failed) / cachedExtraction.total) * 100) };
        return { status: 'pending', progress: 0 };
    })();

    const initialSca = ((): { status: TabProcessStatus; progress: number } => {
        if (!cachedScaStatus) return { status: 'pending', progress: 0 };
        if (SCAN_RUNNING_STATUSES.has(cachedScaStatus)) return { status: 'running', progress: SCA_PROGRESS_BY_STATUS[cachedScaStatus] ?? 0 };
        return { status: 'finished', progress: SCA_PROGRESS_BY_STATUS[cachedScaStatus] ?? 100 };
    })();

    const initialMl = ((): TabProcessStatus => {
        if (cachedMlPrediction != null) return 'finished';
        if (initialMetrics.status !== 'finished') return 'pending';
        return getCachedMlStatus(id ?? '');
    })();

    const [processStatuses, setProcessStatuses] = useState<ProcessStatusMap>({
        metrics: initialMetrics.status,
        ml: initialMl,
        sca: initialSca.status,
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
            let nextMetrics: TabProcessStatus = 'pending';
            let nextMl: TabProcessStatus = getCachedMlStatus(id);
            let nextSca: TabProcessStatus = 'pending';
            let nextMetricsProgress = 0;
            let nextScaProgress = 0;
            let extractionStatus: ExtractionStatus | null = null;
            let nextScaStatus: ScaStatus | null = getProjectEntry(id)?.scaStatus ?? null;
            const applyScaStatus = (status: ScaStatus | null) => {
                if (!status) return;
                if (SCAN_RUNNING_STATUSES.has(status)) {
                    nextSca = 'running';
                } else {
                    nextSca = 'finished';
                }
                nextScaProgress = SCA_PROGRESS_BY_STATUS[status] ?? 0;
            };

            try {
                const metrics = await getExtractionStatus(id);
                extractionStatus = metrics;
                if (metrics.total > 0 && metrics.pending === 0) {
                    nextMetrics = 'finished';
                    nextMetricsProgress = 100;
                } else if (metrics.total > 0 && metrics.pending > 0) {
                    nextMetrics = 'running';
                    nextMetricsProgress = toPercent(((metrics.completed + metrics.failed) / metrics.total) * 100);
                }
            } catch {
                nextMetrics = 'pending';
                nextMetricsProgress = 0;
            }

            if (nextMetrics !== 'finished') {
                nextMl = 'pending';
            }

            // Check ML from context
            const currentEntry = getProjectEntry(id);
            if (currentEntry?.mlPrediction != null) {
                nextMl = 'finished';
            }

            const scanId = getCachedScanId(id);
            if (scanId && !isAnalysisResultRoute) {
                try {
                    const scan = await getScaScan(scanId);
                    nextScaStatus = scan.status;
                    applyScaStatus(scan.status);
                } catch (err: unknown) {
                    if (err instanceof ApiRequestError && err.status === 404) {
                        clearCachedScanId(id);
                    }
                    nextSca = 'pending';
                    nextScaProgress = 0;
                }
            } else {
                applyScaStatus(nextScaStatus);
            }

            const nextMlProgress = nextMl === 'finished' ? 100 : nextMl === 'running' ? 60 : 0;

            if (!active) return;
            if (extractionStatus || scanId) {
                setProjectEntry(id, {
                    extractionStatus,
                    scaScanId: scanId ?? null,
                    scaStatus: nextScaStatus,
                });
            }
            setProcessStatuses({
                metrics: nextMetrics,
                ml: nextMl,
                sca: nextSca,
            });
            setProcessProgress({
                repository: isRepositoryReady ? 100 : 0,
                metrics: nextMetricsProgress,
                ml: nextMlProgress,
                sca: nextScaProgress,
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


    const isMetricsDone = cachedEntry?.extractionStatus
        ? (cachedEntry.extractionStatus.total > 0
            && (cachedEntry.extractionStatus.pending === 0
                || cachedEntry.extractionStatus.completed + cachedEntry.extractionStatus.failed >= cachedEntry.extractionStatus.total))
        : processProgress.metrics >= 100;
    const isMlDone = cachedMlPrediction != null || processProgress.ml >= 100;
    const isScaDone = cachedEntry?.scaStatus
        ? cachedEntry.scaStatus === 'completed'
        : processProgress.sca >= 100;
    const isRiskDone = cachedRiskStatus === 'completed';
    const isAnalysisReady = isRepositoryReady && isMetricsDone && isScaDone;

    // Define tabs with their labels and target paths
    const tabs: TabItem[] = [
        { label: 'Repository', path: `/project/${projectId}`, exact: true },
        { label: 'Metrics', path: `/project/${projectId}/metrics`, processKey: 'metrics' as ProcessKey },
        { label: 'ML Predictions', path: `/project/${projectId}/predictions`, processKey: 'ml' as ProcessKey },
        { label: 'Static Analysis', path: `/project/${projectId}/static-analysis`, processKey: 'sca' as ProcessKey },
        { label: 'Analysis Result', path: `/project/${projectId}/analysis-result`, disabled: !isAnalysisReady },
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

    return (
        <div className="project-tabs-container">
            <div className="nav-tabs-scroll">
                {tabs.map((tab) => (
                    <button
                        key={tab.path}
                        className={`nav-tab ${isActive(tab.path, tab.exact) ? 'active' : ''}`}
                        onClick={() => {
                            if (tab.disabled) return;
                            void navigate(tab.path);
                        }}
                        disabled={tab.disabled}
                        aria-disabled={tab.disabled}
                        title={tab.disabled ? 'Complete Metrics and Static Analysis to unlock.' : undefined}
                    >
                        <span>{tab.label}</span>
                    </button>
                ))}
            </div>
            {id && (
                <div className="pipeline-progress-section">
                    <div className="pipeline-progress-track" aria-label="Analysis progress pipeline">
                        <div className="pipeline-progress-fill" style={{ width: `${overallProgress}%` }} />
                    </div>
                    <div className="pipeline-progress-meta">
                        <span className={`pipeline-step ${isRepositoryReady ? 'finished' : 'pending'}`}>
                            <span className={`pipeline-step-icon ${isRepositoryReady ? 'finished' : 'pending'}`} aria-hidden="true">
                                {isRepositoryReady ? 'V' : ''}
                            </span>
                            Repository
                        </span>
                        <span className={`pipeline-step ${isMetricsDone ? 'finished' : processStatuses.metrics === 'running' ? 'running' : 'pending'}`}>
                            <span className={`pipeline-step-icon ${isMetricsDone ? 'finished' : processStatuses.metrics === 'running' ? 'running' : 'pending'}`} aria-hidden="true">
                                {isMetricsDone ? 'V' : ''}
                            </span>
                            Metrics
                        </span>
                        <span className={`pipeline-step ${isMlDone ? 'finished' : processStatuses.ml === 'running' ? 'running' : 'pending'}`}>
                            <span className={`pipeline-step-icon ${isMlDone ? 'finished' : processStatuses.ml === 'running' ? 'running' : 'pending'}`} aria-hidden="true">
                                {isMlDone ? 'V' : ''}
                            </span>
                            ML
                        </span>
                        <span className={`pipeline-step ${isScaDone ? 'finished' : processStatuses.sca === 'running' ? 'running' : 'pending'}`}>
                            <span className={`pipeline-step-icon ${isScaDone ? 'finished' : processStatuses.sca === 'running' ? 'running' : 'pending'}`} aria-hidden="true">
                                {isScaDone ? 'V' : ''}
                            </span>
                            SCA
                        </span>
                        <span className={`pipeline-step ${isRiskDone ? 'finished' : 'pending'}`}>
                            <span className={`pipeline-step-icon ${isRiskDone ? 'finished' : 'pending'}`} aria-hidden="true">
                                {isRiskDone ? 'V' : ''}
                            </span>
                            Risk
                        </span>
                        <span className="pipeline-overall-value">{overallProgress}%</span>
                    </div>
                </div>
            )}
        </div>
    );
}

export default ProjectTabs;
