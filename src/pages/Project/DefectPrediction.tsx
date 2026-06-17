import {useCallback, useEffect, useMemo, useState} from 'react';
import {useOutletContext, useParams} from 'react-router-dom';
import {FaBug, FaBullseye, FaCubes, FaExclamationTriangle, FaFileCode} from 'react-icons/fa';
import {getLatestProjectPredictions} from '../../services/projectService';
import {ApiRequestError, predictProject} from '../../services/scaMlService';
import type {MlPredictionItem, MlPredictionResponse, WorkflowStepStatus} from '../../types';
import type {ProjectOutletContext} from './ProjectLayout';
import {useProjectFlow} from '../../context/ProjectFlowContext';
import {writeCachedMlStatus} from '../../utils/projectFlowCache';
import {ExcelExportButton, type ExcelRow} from '../../components/common/ExcelExportControls';
import './Project.css';
import './MetricsResults.css';
import './AnalysisResult.css';
import './DefectPrediction.css';

type MlSortKey = 'file_path' | 'defect_probability';
type MlSortDir = 'asc' | 'desc';

function toActionableError(err: unknown, fallback: string): string {
    if (err instanceof ApiRequestError) {
        if (err.status === 404) return 'No extracted metrics found yet. Wait for extraction to finish, then retry prediction.';
        if (err.status === 409) return 'Metrics extraction is still running. Please wait and retry when pending files reach zero.';
        if (err.status === 422) return 'Extraction finished but no completed metric rows were generated. Check failed files and run extraction again.';
        if ([502, 503, 504].includes(err.status)) return 'ML service is temporarily unavailable. Please retry in a few moments.';
        return err.message;
    }
    return err instanceof Error ? err.message : fallback;
}

function DefectPrediction() {
    const { id: projectId } = useParams<{ id: string }>();
    const { workflowStatus, refreshWorkflowStatus } = useOutletContext<ProjectOutletContext>();
    const { cache, getProjectEntry, setProjectEntry } = useProjectFlow();
    const initialCachedEntry = projectId ? getProjectEntry(projectId) : null;

    const [result, setResult] = useState<MlPredictionResponse | null>(() => initialCachedEntry?.mlPrediction ?? null);
    const [isLoading, setIsLoading] = useState(() => !initialCachedEntry?.mlPrediction);
    const [isRunning, setIsRunning] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isResultVisible, setIsResultVisible] = useState(() => Boolean(initialCachedEntry?.mlPrediction?.predictions?.length));
    const [predictionStatus, setPredictionStatus] = useState<WorkflowStepStatus>('not_started');
    const [searchQuery, setSearchQuery] = useState('');
    const [sortKey, setSortKey] = useState<MlSortKey>('defect_probability');
    const [sortDir, setSortDir] = useState<MlSortDir>('desc');
    const [metricsReady, setMetricsReady] = useState(() => (initialCachedEntry?.metrics?.length ?? 0) > 0);
    const workflowMlStatus = workflowStatus?.workflow.steps.ml.status;
    const cachedMetricsReady = projectId ? (cache[projectId]?.metrics?.length ?? 0) > 0 : false;

    const getRiskLabel = (probability: number): 'High' | 'Medium' | 'Low' => {
        if (probability >= 0.7) return 'High';
        if (probability >= 0.4) return 'Medium';
        return 'Low';
    };

    const toPercent = (value: number): string => `${(value * 100).toFixed(1)}%`;

    const filteredPredictions = useMemo(() => {
        const predictions = result?.predictions ?? [];
        return predictions.filter((item) => {
            const fileName = item.file_path.split('/').pop() ?? item.file_path;
            const query = searchQuery.trim().toLowerCase();
            return !query
                || fileName.toLowerCase().includes(query)
                || item.file_path.toLowerCase().includes(query);
        }).sort((a, b) => {
            const getSortValue = (item: MlPredictionItem): number | string => {
                if (sortKey === 'file_path') return (item.file_path.split('/').pop() ?? item.file_path).toLowerCase();
                if (sortKey === 'defect_probability') return item.defect_probability;
                return item.defect_probability;
            };
            const aVal = getSortValue(a);
            const bVal = getSortValue(b);
            const comparison = typeof aVal === 'string' && typeof bVal === 'string'
                ? aVal.localeCompare(bVal, undefined, { sensitivity: 'base', numeric: true })
                : Number(aVal) - Number(bVal);
            if (comparison === 0) return a.file_path.localeCompare(b.file_path);
            return sortDir === 'asc' ? comparison : -comparison;
        });
    }, [result?.predictions, searchQuery, sortDir, sortKey]);

    const riskSummary = useMemo(() => {
        const predictions = result?.predictions ?? [];
        return predictions.reduce(
            (acc, item) => {
                const risk = getRiskLabel(item.defect_probability);
                if (risk === 'High') acc.high += 1;
                else if (risk === 'Medium') acc.medium += 1;
                else acc.low += 1;
                return acc;
            },
            { high: 0, medium: 0, low: 0 },
        );
    }, [result?.predictions]);

    const showPredictionProgress = isRunning || predictionStatus === 'running' || predictionStatus === 'queued';
    const isPredictionStale = predictionStatus === 'stale';
    const shouldShowPredictionLoading = (
        !result
        && !error
        && (isLoading || showPredictionProgress || !metricsReady)
    ) || (
        Boolean(result)
        && !isResultVisible
        && !error
    );

    useEffect(() => {
        if (!result?.predictions?.length) {
            setIsResultVisible(false);
            return;
        }

        const timer = window.setTimeout(() => {
            setIsResultVisible(true);
        }, 100);
        return () => window.clearTimeout(timer);
    }, [result?.predictions?.length]);

    const handleSort = (key: MlSortKey): void => {
        if (sortKey === key) {
            setSortDir((current) => (current === 'asc' ? 'desc' : 'asc'));
            return;
        }
        setSortKey(key);
        setSortDir(key === 'defect_probability' ? 'desc' : 'asc');
    };

    const SortIcon = ({ col }: { col: MlSortKey }) => {
        if (sortKey !== col) return <span className="sort-icon neutral">↕</span>;
        return <span className="sort-icon active">{sortDir === 'asc' ? '↑' : '↓'}</span>;
    };

    const buildMlExport = () => {
        const rows: ExcelRow[] = filteredPredictions.map((item) => {
            const fileName = item.file_path.split('/').pop() ?? item.file_path;
            const dirPath = item.file_path.includes('/')
                ? item.file_path.substring(0, item.file_path.lastIndexOf('/'))
                : '';
            return {
                'File Path': item.file_path,
                'File Name': fileName,
                'Directory': dirPath,
                'Defect Probability': item.defect_probability,
                'Defect Probability %': toPercent(item.defect_probability),
                'Prediction': item.is_defective ? 'Defective' : 'Clean',
            };
        });
        const safeName = (projectId || 'project').replace(/[\\/:*?"<>|]/g, '_');
        return {
            rows,
            sheetName: 'ML Predictions',
            fileName: `${safeName} - ML Predictions.xlsx`,
        };
    };

    const applyPredictionResult = useCallback((prediction: MlPredictionResponse, status: WorkflowStepStatus = 'ready') => {
        if (!projectId) return;
        setResult(prediction);
        setPredictionStatus(status);
        setProjectEntry(projectId, {
            mlPrediction: prediction,
        });
    }, [projectId, setProjectEntry]);

    useEffect(() => {
        if (!projectId) {
            setError('Project id is missing.');
            setIsLoading(false);
            return;
        }

        let isMounted = true;

        const loadData = async (): Promise<void> => {
            const cachedEntry = getProjectEntry(projectId);
            if (cachedEntry?.mlPrediction?.predictions?.length) {
                setResult(cachedEntry.mlPrediction);
                setPredictionStatus(workflowMlStatus ?? 'ready');
                setMetricsReady((cachedEntry.metrics?.length ?? 0) > 0);
                setIsRunning(false);
                setIsLoading(false);
                setError(null);
                return;
            }
            if (workflowMlStatus === 'running' || workflowMlStatus === 'queued') {
                setPredictionStatus(workflowMlStatus);
                setResult(null);
                setIsRunning(true);
                setIsLoading(false);
                return;
            }
            setIsLoading(true);
            setError(null);
            try {
                const latest = await getLatestProjectPredictions(projectId);
                if (!isMounted) return;
                const prediction: MlPredictionResponse = {
                    project_id: latest.project_id,
                    total_files: latest.summary.total_files,
                    defective_files: latest.summary.defective_files,
                    defect_ratio: latest.summary.defect_ratio,
                    predictions: latest.predictions,
                };
                setPredictionStatus(latest.status);
                setMetricsReady(cachedMetricsReady);
                setProjectEntry(projectId, {
                    mlPrediction: latest.predictions.length > 0 ? prediction : null,
                    mlModelInfo: latest.model_info,
                });
                if (latest.predictions.length > 0) {
                    setResult(prediction);
                } else {
                    setResult(null);
                }
            } catch (err: unknown) {
                if (!isMounted) return;
                setError(toActionableError(err, 'Failed to load prediction results.'));
            } finally {
                if (isMounted) {
                    setIsRunning(false);
                    setIsLoading(false);
                }
            }
        };

        void loadData();

        return () => {
            isMounted = false;
        };
    }, [cachedMetricsReady, getProjectEntry, projectId, setProjectEntry, workflowMlStatus]);

    useEffect(() => {
        if (!projectId) return;
        const prediction = cache[projectId]?.mlPrediction;
        if (!prediction) return;
        setResult(prediction);
        setIsRunning(false);
        setIsLoading(false);
        setError(null);
    }, [cache, projectId]);

    useEffect(() => {
        setMetricsReady(cachedMetricsReady);
        const mlStatus = workflowStatus?.workflow.steps.ml.status;
        if (mlStatus) {
            setPredictionStatus(mlStatus);
            setIsRunning(mlStatus === 'running' || mlStatus === 'queued');
            if (mlStatus === 'running' || mlStatus === 'queued') {
                setResult(null);
            }
        }
    }, [cachedMetricsReady, workflowStatus]);

    async function handleRunPrediction(): Promise<void> {
        if (!projectId) return;
        setIsRunning(true);
        setError(null);
        setPredictionStatus('running');
        writeCachedMlStatus(projectId, 'running');
        try {
            const prediction = await predictProject(projectId);
            writeCachedMlStatus(projectId, 'finished');
            applyPredictionResult(prediction, 'ready');
            await refreshWorkflowStatus().catch(() => {});
        } catch (err: unknown) {
            writeCachedMlStatus(projectId, 'error');
            setPredictionStatus('failed');
            setError(toActionableError(err, 'Failed to run prediction.'));
        } finally {
            setIsRunning(false);
        }
    }

    if (shouldShowPredictionLoading) {
        return (
            <>
                <div className="card-header-flex" style={{ marginBottom: '1rem' }}>
                    <div>
                        <h2 className="breadcrumb-title">Defect Prediction Results</h2>
                        <p className="breadcrumb-repo">ML-powered defect probability analysis</p>
                    </div>
                </div>
                <div className="content-card project-state-card">
                    <div className="project-state-content">
                        <div className="project-state-icon gear-loading">⚙️</div>
                        <h3>{metricsReady ? 'ML prediction is in progress...' : 'Waiting for metrics...'}</h3>
                        <p className="light-text">
                            {metricsReady
                                ? 'The backend is preparing the saved prediction results.'
                                : 'Run prediction after metric extraction is ready.'}
                        </p>
                    </div>
                </div>
            </>
        );
    }

    return (
        <>
                <div className="card-header-flex" style={{ marginBottom: '1rem' }}>
                    <div>
                        <h2 className="breadcrumb-title">Defect Prediction Results</h2>
                        <p className="breadcrumb-repo">ML-powered defect probability analysis</p>
                    </div>
                </div>

                {error && (
                    <div className="content-card" style={{ borderLeft: '4px solid #ef4444' }}>
                        <strong style={{ color: '#ef4444' }}>Prediction error:</strong> {error}
                    </div>
                )}

                {isPredictionStale && (
                    <div className="content-card" style={{ borderLeft: '4px solid #f79009' }}>
                        <strong style={{ color: '#b54708' }}>Stale predictions:</strong> These ML results were generated for an older commit. Run prediction again to refresh them.
                    </div>
                )}

                {!result && !isLoading && !showPredictionProgress && (
                    <div className="content-card project-state-card">
                        <div className="project-state-content">
                            <div className="project-state-icon gear-loading">⚙️</div>
                            <h3>{metricsReady ? 'No saved ML predictions yet.' : 'Metrics are not ready yet.'}</h3>
                            <p className="light-text">
                                {metricsReady
                                    ? 'Run prediction to generate and persist the ML results for this project.' 
                                    : 'Complete metrics extraction before running prediction.'}
                            </p>
                            <button
                                className="btn-primary-sm"
                                type="button"
                                onClick={() => { void handleRunPrediction(); }}
                                disabled={!metricsReady || isRunning}
                            >
                                {isRunning ? 'Running Prediction...' : 'Run Prediction'}
                            </button>
                        </div>
                    </div>
                )}

                <div className="ml-summary-grid">
                    <div className="metric-card ml-summary-card mcard-indigo">
                        <div className="mcard-icon-row">
                            <div className="mcard-icon"><FaCubes /></div>
                            <span className="mcard-tag">Total</span>
                        </div>
                        <div className="metric-value">{result?.total_files ?? 0}</div>
                        <div className="metric-label">Files Scored</div>
                        <div className="mcard-bar" />
                    </div>
                    <div className="metric-card ml-summary-card mcard-rose">
                        <div className="mcard-icon-row">
                            <div className="mcard-icon"><FaBug /></div>
                            <span className="mcard-tag">Defects</span>
                        </div>
                        <div className="metric-value">{result?.defective_files ?? 0}</div>
                        <div className="metric-label">Defective Files</div>
                        <div className="mcard-bar" />
                    </div>
                    <div className="metric-card ml-summary-card mcard-violet">
                        <div className="mcard-icon-row">
                            <div className="mcard-icon"><FaBullseye /></div>
                            <span className="mcard-tag">Ratio</span>
                        </div>
                        <div className="metric-value">{result ? toPercent(result.defect_ratio) : '—'}</div>
                        <div className="metric-label">Defect Ratio</div>
                        <div className="mcard-bar" />
                    </div>
                    <div className="metric-card ml-summary-card mcard-amber">
                        <div className="mcard-icon-row">
                            <div className="mcard-icon"><FaExclamationTriangle /></div>
                            <span className="mcard-tag">High</span>
                        </div>
                        <div className="metric-value">{riskSummary.high}</div>
                        <div className="metric-label">High Risk Files</div>
                        <div className="mcard-bar" />
                    </div>
                </div>

                <div className="content-card ml-predictions-card">
                    <div className="ml-table-header">
                        <div>
                            <h3>Module Predictions</h3>
                            <p className="light-text">Sorted by highest predicted defect probability.</p>
                        </div>
                        <div className="ml-toolbar">
                            <input
                                className="metrics-search-input ml-search"
                                type="search"
                                placeholder="Search files"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                            />
                            <ExcelExportButton
                                buildExport={buildMlExport}
                                disabled={filteredPredictions.length === 0}
                                title="Export visible ML prediction rows to Excel"
                                toastFileName={`${projectId || 'Project'} - ML Predictions.xlsx`}
                            />
                        </div>
                    </div>

                    <div className="analysis-table-shell ml-files-shell">
                        <div className="analysis-table-horizontal">
                            <div className="analysis-table-header-row ml-files-header-row">
                                <span>
                                    <button type="button" className="analysis-sort-header" onClick={() => handleSort('file_path')}>
                                        File <span><SortIcon col="file_path" /></span>
                                    </button>
                                </span>
                                <span>
                                    <button type="button" className="analysis-sort-header" onClick={() => handleSort('defect_probability')}>
                                        Defect Probability <span><SortIcon col="defect_probability" /></span>
                                    </button>
                                </span>
                                <span>Prediction</span>
                            </div>
                            <div className="analysis-table-body-scroll ml-files-body-scroll">
                                <table className="analysis-table predictions-table ml-analysis-table">
                                    <colgroup>
                                        <col className="ml-col-module" />
                                        <col className="ml-col-probability" />
                                        <col className="ml-col-prediction" />
                                    </colgroup>
                                    <tbody>
                                {filteredPredictions.length === 0 && (
                                    <tr>
                                        <td colSpan={3} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                                            {isRunning
                                                ? 'Running ML prediction...'
                                                : metricsReady
                                                    ? 'No prediction rows available.'
                                                    : 'Metrics must finish before predictions can run.'}
                                        </td>
                                    </tr>
                                )}
                                {filteredPredictions.map((item: MlPredictionItem) => {
                                    const probability = toPercent(item.defect_probability);
                                    const fileName = item.file_path.split('/').pop() ?? item.file_path;
                                    const dirPath = item.file_path.includes('/')
                                        ? item.file_path.substring(0, item.file_path.lastIndexOf('/'))
                                        : '';
                                    return (
                                    <tr key={item.file_path} className="analysis-asset-row prediction-row">
                                        <td data-label="File">
                                            <div className="analysis-list-asset">
                                                <span className="analysis-asset-icon file">
                                                    <FaFileCode aria-hidden="true" />
                                                </span>
                                                <div>
                                                    <div className="analysis-asset-name">{fileName}</div>
                                                    {dirPath && <div className="analysis-asset-sub">{dirPath}</div>}
                                                </div>
                                            </div>
                                        </td>
                                        <td data-label="Defect Probability">
                                            <div className="probability-cell">
                                                <span>{probability}</span>
                                                <div className="probability-track">
                                                    <div className="probability-fill" style={{ width: probability }} />
                                                </div>
                                            </div>
                                        </td>
                                        <td data-label="Prediction">
                                            <span className={`prediction-badge ${item.is_defective ? 'defective' : 'clean'}`}>
                                                {item.is_defective ? 'Defective' : 'Clean'}
                                            </span>
                                        </td>
                                    </tr>
                                );
                                })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
        </>
    );
}

export default DefectPrediction;
