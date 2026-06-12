import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { FaBug, FaBullseye, FaCubes, FaExclamationTriangle, FaFileCode } from 'react-icons/fa';
import { getExtractionStatus } from '../../services/projectService';
import { ApiRequestError, getModelInfo, predictProject } from '../../services/scaMlService';
import type { MlPredictionItem, MlPredictionResponse } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import { getCachedMlStatus, writeCachedMlStatus } from '../../utils/projectFlowCache';
import './Project.css';
import './MetricsResults.css';
import './AnalysisResult.css';
import './DefectPrediction.css';

type MlSortKey = 'file_path' | 'defect_probability' | 'risk';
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
    const { cache, getProjectEntry, setProjectEntry } = useProjectFlow();
    const initialCachedEntry = projectId ? getProjectEntry(projectId) : null;

    const [result, setResult] = useState<MlPredictionResponse | null>(() => initialCachedEntry?.mlPrediction ?? null);
    const [isLoading, setIsLoading] = useState(() => !initialCachedEntry?.mlPrediction);
    const [isRunning, setIsRunning] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [riskFilter, setRiskFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
    const [sortKey, setSortKey] = useState<MlSortKey>('defect_probability');
    const [sortDir, setSortDir] = useState<MlSortDir>('desc');
    const [metricsReady, setMetricsReady] = useState(() => {
        const cachedStatus = initialCachedEntry?.extractionStatus;
        return Boolean(cachedStatus && cachedStatus.total > 0 && cachedStatus.pending === 0);
    });

    const getRiskLabel = (probability: number): 'High' | 'Medium' | 'Low' => {
        if (probability >= 0.7) return 'High';
        if (probability >= 0.4) return 'Medium';
        return 'Low';
    };

    const getRiskClass = (risk: 'High' | 'Medium' | 'Low'): string => {
        if (risk === 'High') return 'risk-badge-high';
        if (risk === 'Medium') return 'risk-badge-medium';
        return 'risk-badge-low';
    };

    const toPercent = (value: number): string => `${(value * 100).toFixed(1)}%`;

    const filteredPredictions = useMemo(() => {
        const predictions = result?.predictions ?? [];
        return predictions.filter((item) => {
            const fileName = item.file_path.split('/').pop() ?? item.file_path;
            const query = searchQuery.trim().toLowerCase();
            const matchesQuery = !query
                || fileName.toLowerCase().includes(query)
                || item.file_path.toLowerCase().includes(query);
            const risk = getRiskLabel(item.defect_probability).toLowerCase();
            const matchesRisk = riskFilter === 'all' || risk === riskFilter;
            return matchesQuery && matchesRisk;
        }).sort((a, b) => {
            const getSortValue = (item: MlPredictionItem): number | string => {
                if (sortKey === 'file_path') return item.file_path;
                if (sortKey === 'defect_probability') return item.defect_probability;
                const risk = getRiskLabel(item.defect_probability);
                if (risk === 'High') return 3;
                if (risk === 'Medium') return 2;
                return 1;
            };
            const aVal = getSortValue(a);
            const bVal = getSortValue(b);
            const comparison = typeof aVal === 'string' && typeof bVal === 'string'
                ? aVal.localeCompare(bVal, undefined, { sensitivity: 'base', numeric: true })
                : Number(aVal) - Number(bVal);
            if (comparison === 0) return a.file_path.localeCompare(b.file_path);
            return sortDir === 'asc' ? comparison : -comparison;
        });
    }, [result?.predictions, riskFilter, searchQuery, sortDir, sortKey]);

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

    const showPredictionProgress = isRunning || (metricsReady && !result && !error);

    const handleSort = (key: MlSortKey): void => {
        if (sortKey === key) {
            setSortDir((current) => (current === 'asc' ? 'desc' : 'asc'));
            return;
        }
        setSortKey(key);
        setSortDir(key === 'defect_probability' || key === 'risk' ? 'desc' : 'asc');
    };

    const SortIcon = ({ col }: { col: MlSortKey }) => {
        if (sortKey !== col) return <span className="sort-icon neutral">↕</span>;
        return <span className="sort-icon active">{sortDir === 'asc' ? '↑' : '↓'}</span>;
    };

    useEffect(() => {
        if (!projectId) {
            setError('Project id is missing.');
            setIsLoading(false);
            return;
        }

        const cachedEntry = getProjectEntry(projectId);
        if (cachedEntry?.mlPrediction) {
            setResult(cachedEntry.mlPrediction);
            if (cachedEntry.extractionStatus) {
                const ready = cachedEntry.extractionStatus.pending === 0;
                setMetricsReady(ready);
            }
            setIsLoading(false);
            return;
        }

        if (getCachedMlStatus(projectId) === 'running') {
            setMetricsReady(true);
            setIsRunning(true);
            setIsLoading(false);
            return;
        }

        let isMounted = true;

        const loadData = async (): Promise<void> => {
            setIsLoading(true);
            setError(null);

            try {
                const model = await getModelInfo().catch(() => null);

                if (!isMounted) return;

                const status = await getExtractionStatus(projectId);
                if (!isMounted) return;
                const ready = status.total > 0 && status.pending === 0;
                setMetricsReady(ready);
                setProjectEntry(projectId, {
                    mlModelInfo: model ?? null,
                    extractionStatus: status,
                });

                if (!ready) {
                    writeCachedMlStatus(projectId, 'pending');
                    return;
                }

                setIsRunning(true);
                writeCachedMlStatus(projectId, 'running');
                const prediction = await predictProject(projectId);
                if (!isMounted) return;
                writeCachedMlStatus(projectId, 'finished');
                setResult(prediction);
                setProjectEntry(projectId, {
                    mlPrediction: prediction,
                    mlModelInfo: model ?? null,
                });
            } catch (err: unknown) {
                if (!isMounted) return;
                writeCachedMlStatus(projectId, 'error');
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
    }, [getProjectEntry, projectId, setProjectEntry]);

    useEffect(() => {
        if (!projectId) return;
        const prediction = cache[projectId]?.mlPrediction;
        if (!prediction) return;
        setResult(prediction);
        setIsRunning(false);
        setIsLoading(false);
        setError(null);
    }, [cache, projectId]);

    if (!result && !error && (isLoading || showPredictionProgress || !metricsReady)) {
        return (
            <div className="content-card static-analysis-progress-card">
                <div className="gear-loading static-analysis-gear">⚙️</div>
                <div>
                    <h3>{metricsReady ? 'Running ML defect prediction...' : 'Waiting for metrics...'}</h3>
                    <p className="light-text">
                        {metricsReady
                            ? 'Scoring project files with the trained ensemble model.'
                            : 'ML predictions will start when metric extraction is ready.'}
                    </p>
                </div>
            </div>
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
                            <div className="search-bar ml-search">
                                <input
                                    type="text"
                                    placeholder="Search modules..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                            <div className="ml-filter-group" aria-label="Risk filter">
                                <button className={`ml-filter-btn ${riskFilter === 'all' ? 'active' : ''}`} onClick={() => setRiskFilter('all')}>All</button>
                                <button className={`ml-filter-btn ${riskFilter === 'high' ? 'active' : ''}`} onClick={() => setRiskFilter('high')}>High</button>
                                <button className={`ml-filter-btn ${riskFilter === 'medium' ? 'active' : ''}`} onClick={() => setRiskFilter('medium')}>Medium</button>
                                <button className={`ml-filter-btn ${riskFilter === 'low' ? 'active' : ''}`} onClick={() => setRiskFilter('low')}>Low</button>
                            </div>
                        </div>
                    </div>

                    <div className="analysis-table-shell ml-files-shell">
                        <div className="analysis-table-horizontal">
                            <div className="analysis-table-header-row ml-files-header-row">
                                <span>
                                    <button type="button" className="analysis-sort-header" onClick={() => handleSort('file_path')}>
                                        Module <span><SortIcon col="file_path" /></span>
                                    </button>
                                </span>
                                <span>
                                    <button type="button" className="analysis-sort-header" onClick={() => handleSort('defect_probability')}>
                                        Defect Probability <span><SortIcon col="defect_probability" /></span>
                                    </button>
                                </span>
                                <span>Prediction</span>
                                <span>
                                    <button type="button" className="analysis-sort-header" onClick={() => handleSort('risk')}>
                                        Risk Level <span><SortIcon col="risk" /></span>
                                    </button>
                                </span>
                            </div>
                            <div className="analysis-table-body-scroll ml-files-body-scroll">
                                <table className="analysis-table predictions-table ml-analysis-table">
                                    <colgroup>
                                        <col className="ml-col-module" />
                                        <col className="ml-col-probability" />
                                        <col className="ml-col-prediction" />
                                        <col className="ml-col-risk" />
                                    </colgroup>
                                    <tbody>
                                {filteredPredictions.length === 0 && (
                                    <tr>
                                        <td colSpan={4} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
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
                                    const risk = getRiskLabel(item.defect_probability);
                                    const fileName = item.file_path.split('/').pop() ?? item.file_path;
                                    const dirPath = item.file_path.includes('/')
                                        ? item.file_path.substring(0, item.file_path.lastIndexOf('/'))
                                        : '';
                                    return (
                                    <tr key={item.file_path} className="analysis-asset-row prediction-row">
                                        <td data-label="Module">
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
                                        <td data-label="Risk Level">
                                            <span className={`ml-risk-pill ${getRiskClass(risk)}`}>{risk}</span>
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
