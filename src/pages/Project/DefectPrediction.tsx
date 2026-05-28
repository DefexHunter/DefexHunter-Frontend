import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getExtractionStatus } from '../../services/projectService';
import { ApiRequestError, getModelInfo, predictProject } from '../../services/scaMlService';
import type { MlPredictionItem, MlPredictionResponse } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import { getCachedMlStatus, writeCachedMlStatus } from '../../utils/projectFlowCache';
import './Project.css';
import './MetricsResults.css';
import './DefectPrediction.css';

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
    const navigate = useNavigate();
    const { id: projectId } = useParams<{ id: string }>();
    const { cache, getProjectEntry, setProjectEntry } = useProjectFlow();

    const [result, setResult] = useState<MlPredictionResponse | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isRunning, setIsRunning] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [riskFilter, setRiskFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
    const [metricsReady, setMetricsReady] = useState(false);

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
        }).sort((a, b) => b.defect_probability - a.defect_probability);
    }, [result?.predictions, riskFilter, searchQuery]);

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

    if (isLoading) {
        return (
            <div className="content-card" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⏳</div>
                Loading prediction data...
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

                {showPredictionProgress && (
                    <div className="content-card" style={{ textAlign: 'center', padding: '3rem' }}>
                        <div className="gear-loading" style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>⚙️</div>
                        <h3>Running ML defect prediction…</h3>
                        <p className="light-text" style={{ marginBottom: 0 }}>
                            Scoring project files with the trained ensemble model.
                        </p>
                    </div>
                )}

                <div className="ml-summary-grid">
                    <div className="metric-card ml-summary-card">
                        <div className="ml-summary-top">
                            <div className="metric-icon blue">📦</div>
                        </div>
                        <div className="metric-value">{result?.total_files ?? 0}</div>
                        <div className="metric-label">Files Scored</div>
                        <div className="metric-sub">Modules included in ML inference</div>
                    </div>
                    <div className="metric-card ml-summary-card">
                        <div className="ml-summary-top">
                            <div className="metric-icon blue">🐞</div>
                        </div>
                        <div className="metric-value">{result?.defective_files ?? 0}</div>
                        <div className="metric-label">Defective Files</div>
                        <div className="metric-sub">Predicted as defect-prone</div>
                    </div>
                    <div className="metric-card ml-summary-card">
                        <div className="ml-summary-top">
                            <div className="metric-icon blue">🎯</div>
                        </div>
                        <div className="metric-value">{result ? toPercent(result.defect_ratio) : '—'}</div>
                        <div className="metric-label">Defect Ratio</div>
                        <div className="metric-sub">Defective files / scored files</div>
                    </div>
                    <div className="metric-card ml-summary-card">
                        <div className="ml-summary-top">
                            <div className="metric-icon blue">🔴</div>
                            <span className="risk-badge-high">High</span>
                        </div>
                        <div className="metric-value">{riskSummary.high}</div>
                        <div className="metric-label">High Risk Files</div>
                        <div className="metric-sub">Probability at or above 70%</div>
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

                    <div className="projects-table-container metrics-scroll" style={{ overflowX: 'auto' }}>
                        <table className="projects-table predictions-table">
                            <thead>
                                <tr>
                                    <th style={{ width: '30%' }}>Module Name</th>
                                    <th>Defect Probability</th>
                                    <th>Prediction</th>
                                    <th>Risk Level</th>
                                    <th style={{ textAlign: 'right' }}>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredPredictions.length === 0 && (
                                    <tr>
                                        <td colSpan={5} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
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
                                    return (
                                    <tr key={item.file_path} className="prediction-row">
                                        <td>
                                            <div className="project-name-cell">
                                                <div className="project-title">{fileName}</div>
                                                <div className="project-repo">{item.file_path}</div>
                                            </div>
                                        </td>
                                        <td>
                                            <div className="probability-cell">
                                                <span>{probability}</span>
                                                <div className="probability-track">
                                                    <div className="probability-fill" style={{ width: probability }} />
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <span className={`prediction-badge ${item.is_defective ? 'defective' : 'clean'}`}>
                                                {item.is_defective ? 'Defective' : 'Clean'}
                                            </span>
                                        </td>
                                        <td>
                                            <span className={`ml-risk-pill ${getRiskClass(risk)}`}>{risk}</span>
                                        </td>
                                        <td>
                                            <button
                                                className="btn-action ml-details-btn"
                                                onClick={() => { void navigate(`/project/${projectId}/analysis/${encodeURIComponent(item.file_path)}`); }}
                                            >
                                                View Details
                                            </button>
                                        </td>
                                    </tr>
                                );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
        </>
    );
}

export default DefectPrediction;
