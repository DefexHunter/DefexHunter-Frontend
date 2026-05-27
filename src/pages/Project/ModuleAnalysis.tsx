import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getProjectFile, getProjectMetrics } from '../../services/projectService';
import { predictProject } from '../../services/scaMlService';
import type { FileMetrics, MlPredictionItem, ProjectFileContent } from '../../types';
import './Project.css';
import './ModuleAnalysis.css';

function formatBytes(value?: number): string {
    if (typeof value !== 'number') return '—';
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
    return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}

function renderCodeLines(content: string): React.JSX.Element[] {
    return content.split('\n').map((line, index) => (
        <div className="code-line" key={`${index}-${line}`}>
            <span className="line-num">{index + 1}</span>
            <span className="code-content">{line || ' '}</span>
        </div>
    ));
}

function ModuleAnalysis() {
    const params = useParams<{ id: string; '*': string }>();
    const projectId = params.id;
    const rawModulePath = params['*'];
    const modulePath = rawModulePath ? decodeURIComponent(rawModulePath) : null;

    const [prediction, setPrediction] = useState<MlPredictionItem | null>(null);
    const [metric, setMetric] = useState<FileMetrics | null>(null);
    const [fileContent, setFileContent] = useState<ProjectFileContent | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [fileError, setFileError] = useState<string | null>(null);

    useEffect(() => {
        if (!projectId || !modulePath) {
            setError('Module context is missing.');
            setIsLoading(false);
            return;
        }

        let isMounted = true;
        const load = async (): Promise<void> => {
            setIsLoading(true);
            setError(null);
            setFileError(null);
            try {
                const [mlResult, metrics] = await Promise.all([
                    predictProject(projectId),
                    getProjectMetrics(projectId),
                ]);

                if (!isMounted) return;

                const matchedPrediction = mlResult.predictions.find((p) => {
                    const fileName = p.file_path.split('/').pop() ?? p.file_path;
                    return p.file_path === modulePath || fileName === modulePath;
                }) ?? null;

                const matchedMetric = metrics.find((m) => {
                    const fileName = m.file_path.split('/').pop() ?? m.file_path;
                    return m.file_path === modulePath || fileName === modulePath;
                }) ?? null;

                const resolvedFilePath = matchedPrediction?.file_path ?? matchedMetric?.file_path ?? modulePath;
                setPrediction(matchedPrediction);
                setMetric(matchedMetric);

                try {
                    const file = await getProjectFile(projectId, resolvedFilePath);
                    if (!isMounted) return;
                    setFileContent(file);
                } catch (err: unknown) {
                    if (!isMounted) return;
                    setFileError(err instanceof Error ? err.message : 'Failed to load file content.');
                }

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
    }, [modulePath, projectId]);

    const currentMetrics = metric?.metrics_json;
    const displayPath = fileContent?.path ?? prediction?.file_path ?? metric?.file_path ?? modulePath ?? 'Unknown module';

    if (isLoading) {
        return (
            <div className="content-card" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⏳</div>
                Loading module analysis...
            </div>
        );
    }

    return (
        <>
            {error && (
                <div className="content-card" style={{ borderLeft: '4px solid #ef4444', marginBottom: '1rem' }}>
                    <strong style={{ color: '#ef4444' }}>Analysis notice:</strong> {error}
                </div>
            )}

            <div className="metrics-grid module-metrics-grid">
                <div className="metric-card module-metric-card">
                    <div className="metric-icon blue">⚙️</div>
                    <div className="metric-value">{currentMetrics?.CYCLOMATIC_COMPLEXITY?.toFixed(1) ?? '—'}</div>
                    <div className="metric-label">Cyclomatic Complexity</div>
                    <div className="metric-trend neutral">JM1 metric</div>
                </div>
                <div className="metric-card module-metric-card">
                    <div className="metric-icon blue">🔂</div>
                    <div className="metric-value">{currentMetrics?.BRANCH_COUNT ?? '—'}</div>
                    <div className="metric-label">Branch Count</div>
                    <div className="metric-trend neutral">JM1 metric</div>
                </div>
                <div className="metric-card module-metric-card">
                    <div className="metric-icon blue">📉</div>
                    <div className="metric-value">{currentMetrics?.ESSENTIAL_COMPLEXITY?.toFixed(1) ?? '—'}</div>
                    <div className="metric-label">Essential Complexity</div>
                    <div className="metric-trend neutral">JM1 metric</div>
                </div>
                <div className="metric-card module-metric-card">
                    <div className="metric-icon blue">👥</div>
                    <div className="metric-value">{currentMetrics?.LOC_TOTAL ?? '—'}</div>
                    <div className="metric-label">Lines of Code</div>
                    <div className="metric-trend neutral">JM1 metric</div>
                </div>
            </div>

            <div className="charts-grid">
                <div className="content-card module-compact-card">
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

                <div className="content-card module-compact-card">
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

            <div className="content-card no-padding code-viewer-card">
                <div className="code-header code-viewer-header">
                    <div>
                        <h3>Source Code</h3>
                        <p className="light-text">
                            {fileContent
                                ? `${fileContent.repo_full_name} • ${fileContent.ref} • ${formatBytes(fileContent.size)}`
                                : displayPath}
                        </p>
                    </div>
                    {fileContent?.is_binary && <span className="status-badge error">Binary file</span>}
                </div>

                {fileError && (
                    <div className="code-viewer-error">
                        {fileError}
                    </div>
                )}

                {!fileError && fileContent?.is_binary && (
                    <div className="code-viewer-empty">
                        This file is binary, so source text cannot be displayed.
                    </div>
                )}

                {!fileError && !fileContent?.is_binary && (
                    <div className="code-viewer module-code-viewer">
                        {renderCodeLines(fileContent?.content ?? 'No source content returned for this file.')}
                    </div>
                )}
            </div>
        </>
    );
}

export default ModuleAnalysis;
