import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import ProjectTabs from '../../components/Project/ProjectTabs';
import { getExtractionStatus } from '../../services/projectService';
import { ApiRequestError, getModelInfo, predictProject } from '../../services/scaMlService';
import type { MlModelInfo, MlPredictionItem, MlPredictionResponse } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import './Project.css';

type MlTabStatus = 'pending' | 'running' | 'finished';
type CachedMlEntry = { status: MlTabStatus; updatedAt: number };
type CachedMlMap = Record<string, CachedMlEntry>;

const ML_STATUS_CACHE_KEY = 'defexhunter:ml:last-status:v1';

function writeMlStatus(projectId: string, status: MlTabStatus): void {
    try {
        const raw = localStorage.getItem(ML_STATUS_CACHE_KEY);
        const cache = raw ? (JSON.parse(raw) as CachedMlMap) : {};
        cache[projectId] = { status, updatedAt: Date.now() };
        localStorage.setItem(ML_STATUS_CACHE_KEY, JSON.stringify(cache));
    } catch {
        // Ignore local storage failures; prediction flow should still work.
    }
}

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
    const { getProjectEntry, setProjectEntry } = useProjectFlow();

    const [result, setResult] = useState<MlPredictionResponse | null>(null);
    const [modelInfo, setModelInfo] = useState<MlModelInfo | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [isRunning, setIsRunning] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [riskFilter, setRiskFilter] = useState<'all' | 'high' | 'medium' | 'low'>('all');
    const [metricsReady, setMetricsReady] = useState(false);
    const [readinessMessage, setReadinessMessage] = useState<string>('Checking metrics extraction status...');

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

    useEffect(() => {
        if (!projectId) {
            setError('Project id is missing.');
            setIsLoading(false);
            return;
        }

        let isMounted = true;
        const cachedEntry = getProjectEntry(projectId);
        if (cachedEntry?.mlPrediction) {
            setResult(cachedEntry.mlPrediction);
            if (cachedEntry.mlModelInfo) {
                setModelInfo(cachedEntry.mlModelInfo);
            }
            if (cachedEntry.extractionStatus) {
                const ready = cachedEntry.extractionStatus.pending === 0;
                setMetricsReady(ready);
                setReadinessMessage(ready
                    ? 'Metrics are ready. You can run ML prediction.'
                    : 'Metrics extraction still in progress.');
            }
            setIsLoading(false);
            return () => {
                isMounted = false;
            };
        }

        const waitForMetricsReady = async (): Promise<boolean> => {
            const maxAttempts = 40;
            for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
                const status = await getExtractionStatus(projectId);
                if (!isMounted) return false;

                if (status.pending === 0) {
                    setMetricsReady(true);
                    setReadinessMessage('Metrics are ready. You can run ML prediction.');
                    return true;
                }

                setMetricsReady(false);
                setReadinessMessage(`Metrics extraction still in progress (${status.completed + status.failed} / ${status.total}).`);
                await new Promise((resolve) => setTimeout(resolve, 3000));
            }

            setMetricsReady(false);
            setReadinessMessage('Metrics extraction is taking longer than expected. You can retry prediction shortly.');
            return false;
        };

        const loadData = async (): Promise<void> => {
            setIsLoading(true);
            setError(null);

            try {
                const model = await getModelInfo().catch(() => null);

                if (!isMounted) return;

                setModelInfo(model);

                const ready = await waitForMetricsReady();
                if (!isMounted || !ready) {
                    writeMlStatus(projectId, 'pending');
                    setResult(null);
                    return;
                }

                writeMlStatus(projectId, 'running');
                const prediction = await predictProject(projectId);
                if (!isMounted) return;
                writeMlStatus(projectId, 'finished');
                setResult(prediction);
                setProjectEntry(projectId, {
                    mlPrediction: prediction,
                    mlModelInfo: model ?? null,
                });
            } catch (err: unknown) {
                if (!isMounted) return;
                writeMlStatus(projectId, 'pending');
                setError(toActionableError(err, 'Failed to load prediction results.'));
            } finally {
                if (isMounted) {
                    setIsLoading(false);
                }
            }
        };

        void loadData();

        return () => {
            isMounted = false;
        };
    }, [getProjectEntry, projectId, setProjectEntry]);

    const handleRunPrediction = async (): Promise<void> => {
        if (!projectId) return;

        setIsRunning(true);
        setError(null);
        try {
            const status = await getExtractionStatus(projectId);
            if (status.pending > 0) {
                writeMlStatus(projectId, 'pending');
                setMetricsReady(false);
                setReadinessMessage(`Metrics extraction still in progress (${status.completed + status.failed} / ${status.total}).`);
                setError('Metrics are still being extracted. Please wait, then retry prediction.');
                return;
            }

            setMetricsReady(true);
            setReadinessMessage('Metrics are ready.');

            writeMlStatus(projectId, 'running');
            const prediction = await predictProject(projectId);
            writeMlStatus(projectId, 'finished');
            setResult(prediction);
            setProjectEntry(projectId, {
                mlPrediction: prediction,
                mlModelInfo: modelInfo ?? null,
            });
        } catch (err: unknown) {
            writeMlStatus(projectId, 'pending');
            setError(toActionableError(err, 'Failed to run prediction.'));
        } finally {
            setIsRunning(false);
        }
    };

    if (isLoading) {
        return (
            <div className="dashboard-container">
                <Sidebar />
                <main className="dashboard-main" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⏳</div>
                        Loading prediction data...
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
                        <div className="repo-icon"></div>
                        <div>
                            <h2 className="breadcrumb-title">Defect Prediction Results</h2>
                            <p className="breadcrumb-repo">ML-powered defect probability analysis</p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button className="btn-primary-sm" disabled={!metricsReady || isRunning} onClick={() => { void handleRunPrediction(); }}>
                            {isRunning ? 'Running...' : 'Re-run Analysis'}
                        </button>
                    </div>
                </div>

                <ProjectTabs />

                <div className="content-card">
                    <div className="card-header-flex">
                        <div>
                            <h2>Project ML Analysis</h2>
                            <p className="light-text">
                                {(modelInfo?.status ?? 'unknown').toUpperCase()} •
                                RF: {modelInfo?.rf_model_type ?? 'N/A'} •
                                XGB: {modelInfo?.xgb_model_type ?? 'N/A'} •
                                SVM: {modelInfo?.svm_model_type ?? 'N/A'}
                            </p>
                            <p className="light-text" style={{ marginTop: '0.35rem' }}>{readinessMessage}</p>
                        </div>
                        <div className="tag-item" style={{ background: 'rgba(99, 102, 241, 0.1)', color: 'var(--primary)', padding: '0.5rem 1rem', borderRadius: 8 }}>🤖 AI-Powered</div>
                    </div>
                </div>

                {error && (
                    <div className="content-card" style={{ borderLeft: '4px solid #ef4444' }}>
                        <strong style={{ color: '#ef4444' }}>Prediction error:</strong> {error}
                    </div>
                )}

                <div className="metrics-grid">
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>📦</div>
                        </div>
                        <div className="metric-value">{result?.total_files ?? 0}</div>
                        <div className="metric-label">Total Files Scored</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🐞</div>
                        </div>
                        <div className="metric-value">{result?.defective_files ?? 0}</div>
                        <div className="metric-label">Predicted Defective Files</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🎯</div>
                        </div>
                        <div className="metric-value">{result ? toPercent(result.defect_ratio) : '—'}</div>
                        <div className="metric-label">Predicted Defect Ratio</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🔴</div>
                            <span className="risk-badge-high">Critical</span>
                        </div>
                        <div className="metric-value">{riskSummary.high}</div>
                        <div className="metric-label">High Risk Modules</div>
                    </div>
                </div>

                <div className="content-card">
                    <div className="card-header-flex">
                        <h3>Module Predictions</h3>
                        <div className="action-group">
                            <div className="search-bar">
                                <input
                                    type="text"
                                    placeholder="Search modules..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                />
                            </div>
                            <button className={`btn-outline-sm ${riskFilter === 'all' ? 'active' : ''}`} onClick={() => setRiskFilter('all')}>All</button>
                            <button className={`btn-outline-sm ${riskFilter === 'high' ? 'active' : ''}`} onClick={() => setRiskFilter('high')}>High Risk</button>
                            <button className={`btn-outline-sm ${riskFilter === 'medium' ? 'active' : ''}`} onClick={() => setRiskFilter('medium')}>Medium</button>
                            <button className={`btn-outline-sm ${riskFilter === 'low' ? 'active' : ''}`} onClick={() => setRiskFilter('low')}>Low</button>
                        </div>
                    </div>

                    <div className="projects-table-container">
                        <table className="projects-table">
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
                                            No prediction rows available.
                                        </td>
                                    </tr>
                                )}
                                {filteredPredictions.map((item: MlPredictionItem) => {
                                    const probability = toPercent(item.defect_probability);
                                    const risk = getRiskLabel(item.defect_probability);
                                    const fileName = item.file_path.split('/').pop() ?? item.file_path;
                                    return (
                                    <tr key={item.file_path}>
                                        <td>
                                            <div className="project-name-cell">
                                                <div className="project-title">{fileName}</div>
                                                <div className="project-repo">{item.file_path}</div>
                                            </div>
                                        </td>
                                        <td>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                                                <span style={{ fontWeight: 700 }}>{probability}</span>
                                                <div style={{ flex: 1, height: 6, width: 100, background: '#e2e8f0', borderRadius: 3 }}>
                                                    <div style={{ width: probability, height: '100%', background: 'var(--primary)', borderRadius: 3 }}></div>
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <span style={{ background: 'rgba(34, 197, 94, 0.1)', color: '#22c55e', padding: '0.25rem 0.5rem', borderRadius: 4, fontSize: '0.8rem', fontWeight: 600 }}>
                                                {item.is_defective ? 'Defective' : 'Clean'}
                                            </span>
                                        </td>
                                        <td>
                                            <span className={getRiskClass(risk)}>{risk} Risk</span>
                                        </td>
                                        <td style={{ textAlign: 'right' }}>
                                            <button
                                                className="btn-action"
                                                onClick={() => { void navigate(`/project/${projectId}/analysis/${encodeURIComponent(fileName)}`); }}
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
            </main>
        </div>
    );
}

export default DefectPrediction;
