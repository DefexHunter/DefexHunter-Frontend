import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import { getProjectMetrics } from '../../services/projectService';
import { predictProject } from '../../services/scaMlService';
import type { FileMetrics, MlPredictionItem } from '../../types';
import './Project.css';

function ModuleAnalysis() {
    const { id: projectId, module } = useParams<{ id: string; module: string }>();
    const moduleName = module ? decodeURIComponent(module) : null;

    const [prediction, setPrediction] = useState<MlPredictionItem | null>(null);
    const [metric, setMetric] = useState<FileMetrics | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const riskLabel = useMemo(() => {
        if (!prediction) return 'Unknown';
        if (prediction.defect_probability >= 0.7) return 'HIGH';
        if (prediction.defect_probability >= 0.4) return 'MEDIUM';
        return 'LOW';
    }, [prediction]);

    const riskClass = useMemo(() => {
        if (riskLabel === 'HIGH') return 'risk-badge-high';
        if (riskLabel === 'MEDIUM') return 'risk-badge-medium';
        return 'risk-badge-low';
    }, [riskLabel]);

    useEffect(() => {
        if (!projectId || !moduleName) {
            setError('Module context is missing.');
            setIsLoading(false);
            return;
        }

        let isMounted = true;
        const load = async (): Promise<void> => {
            setIsLoading(true);
            setError(null);
            try {
                const [mlResult, metrics] = await Promise.all([
                    predictProject(projectId),
                    getProjectMetrics(projectId),
                ]);

                if (!isMounted) return;

                const matchedPrediction = mlResult.predictions.find((p) => {
                    const fileName = p.file_path.split('/').pop() ?? p.file_path;
                    return p.file_path === moduleName || fileName === moduleName;
                }) ?? null;

                const matchedMetric = metrics.find((m) => {
                    const fileName = m.file_path.split('/').pop() ?? m.file_path;
                    return m.file_path === moduleName || fileName === moduleName;
                }) ?? null;

                setPrediction(matchedPrediction);
                setMetric(matchedMetric);

                if (!matchedPrediction && !matchedMetric) {
                    setError('No prediction/metrics found for this module.');
                }
            } catch (err: unknown) {
                if (!isMounted) return;
                setError(err instanceof Error ? err.message : 'Failed to load module analysis.');
            } finally {
                if (isMounted) {
                    setIsLoading(false);
                }
            }
        };

        void load();

        return () => {
            isMounted = false;
        };
    }, [moduleName, projectId]);

    const currentMetrics = metric?.metrics_json;

    if (isLoading) {
        return (
            <div className="dashboard-container">
                <Sidebar />
                <main className="dashboard-main" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⏳</div>
                        Loading module analysis...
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
                            <h2 className="breadcrumb-title">Module Analysis</h2>
                            <p className="breadcrumb-repo">{projectId} / {moduleName ?? 'unknown module'}</p>
                        </div>
                    </div>
                </div>

                {error && (
                    <div className="content-card" style={{ borderLeft: '4px solid #ef4444', marginBottom: '1rem' }}>
                        <strong style={{ color: '#ef4444' }}>Analysis notice:</strong> {error}
                    </div>
                )}

                <div className="content-card">
                    <div className="card-header-flex">
                        <div>
                            <h1>{moduleName ?? 'Unknown module'}</h1>
                            <div className="meta-tags">
                                <span className="tag-item">{prediction?.file_path ?? metric?.file_path ?? 'File path unavailable'}</span>
                                <span className="tag-item">Status: {metric?.status ?? 'N/A'}</span>
                                <span className="tag-item">Predicted defective: {prediction?.is_defective ? 'Yes' : 'No'}</span>
                            </div>
                        </div>
                        <div className={riskClass} style={{ fontSize: '1rem', padding: '0.75rem 1.5rem' }}>
                            {riskLabel} RISK • {prediction ? `${(prediction.defect_probability * 100).toFixed(1)}%` : 'N/A'}
                        </div>
                    </div>
                </div>

                <div className="content-card">
                    <h3>Prediction Output</h3>
                    <p className="light-text">Data returned by the ML service for this module.</p>
                    <div className="chart-placeholder dark-bg" style={{ height: 300 }}>
                        {prediction
                            ? `Defect Probability: ${(prediction.defect_probability * 100).toFixed(2)}%`
                            : 'No prediction available for this file.'}
                    </div>
                </div>

                <div className="metrics-grid">
                    <div className="metric-card">
                        <div className="metric-icon blue">⚙️</div>
                        <div className="metric-value">{currentMetrics?.CYCLOMATIC_COMPLEXITY?.toFixed(1) ?? '—'}</div>
                        <div className="metric-label">Cyclomatic Complexity</div>
                        <div className="metric-trend neutral">JM1 metric</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">🔂</div>
                        <div className="metric-value">{currentMetrics?.BRANCH_COUNT ?? '—'}</div>
                        <div className="metric-label">Branch Count</div>
                        <div className="metric-trend neutral">JM1 metric</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">📉</div>
                        <div className="metric-value">{currentMetrics?.ESSENTIAL_COMPLEXITY?.toFixed(1) ?? '—'}</div>
                        <div className="metric-label">Essential Complexity</div>
                        <div className="metric-trend neutral">JM1 metric</div>
                    </div>
                    <div className="metric-card">
                        <div className="metric-icon blue">👥</div>
                        <div className="metric-value">{currentMetrics?.LOC_TOTAL ?? '—'}</div>
                        <div className="metric-label">Lines of Code</div>
                        <div className="metric-trend neutral">JM1 metric</div>
                    </div>
                </div>

                <div className="charts-grid">
                    <div className="content-card">
                        <div className="card-header-flex">
                            <h3>Halstead Metrics</h3>
                            <span className="tag-item">From extraction</span>
                        </div>
                        <div className="module-item" style={{ marginBottom: '1rem', padding: '1rem', border: '1px solid var(--border)', borderRadius: 8 }}>
                            <p className="light-text">Effort: {currentMetrics?.HALSTEAD_EFFORT?.toFixed(2) ?? '—'}</p>
                            <p className="light-text">Error Estimate: {currentMetrics?.HALSTEAD_ERROR_EST?.toFixed(4) ?? '—'}</p>
                            <p className="light-text">Volume: {currentMetrics?.HALSTEAD_VOLUME?.toFixed(2) ?? '—'}</p>
                        </div>
                    </div>

                    <div className="content-card">
                        <div className="card-header-flex">
                            <h3>Operators &amp; Operands</h3>
                            <span className="tag-item">From extraction</span>
                        </div>
                        <div className="module-item" style={{ marginBottom: '1rem', padding: '1rem', border: '1px solid var(--border)', borderRadius: 8 }}>
                            <p className="light-text">Operators: {currentMetrics?.NUM_OPERATORS ?? '—'}</p>
                            <p className="light-text">Unique Operators: {currentMetrics?.NUM_UNIQUE_OPERATORS ?? '—'}</p>
                            <p className="light-text">Operands: {currentMetrics?.NUM_OPERANDS ?? '—'}</p>
                            <p className="light-text">Unique Operands: {currentMetrics?.NUM_UNIQUE_OPERANDS ?? '—'}</p>
                        </div>
                    </div>
                </div>

                <div className="content-card">
                    <div className="card-header-flex">
                        <h3>Observations</h3>
                    </div>
                    <p className="light-text" style={{ marginBottom: '0.5rem' }}>
                        {prediction
                            ? `The model predicts ${(prediction.defect_probability * 100).toFixed(1)}% probability of defect in this module.`
                            : 'Prediction unavailable for this module.'}
                    </p>
                    <p className="light-text" style={{ marginBottom: '0.5rem' }}>
                        {currentMetrics
                            ? `Cyclomatic complexity is ${currentMetrics.CYCLOMATIC_COMPLEXITY.toFixed(1)} and Halstead effort is ${currentMetrics.HALSTEAD_EFFORT.toFixed(0)}.`
                            : 'No completed JM1 metrics found for this module.'}
                    </p>
                </div>

            </main>
        </div>
    );
}

export default ModuleAnalysis;
