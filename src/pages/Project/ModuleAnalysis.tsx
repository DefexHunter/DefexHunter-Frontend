import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { getProjectFile, getProjectMetrics } from '../../services/projectService';
import { getLatestScan, predictProject } from '../../services/scaMlService';
import type { FileMetrics, MlPredictionItem, ProjectFileContent, ScaIssue } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import './Project.css';
import './ModuleAnalysis.css';

function renderCodeLines(content: string, scaIssues: ScaIssue[]): React.JSX.Element[] {
    const issuesByLine = new Map<number, ScaIssue[]>();
    scaIssues.forEach((issue) => {
        const issueLine = getIssueLine(issue.file);
        if (issueLine !== null) {
            if (!issuesByLine.has(issueLine)) issuesByLine.set(issueLine, []);
            issuesByLine.get(issueLine).push(issue);
        }
    });

    return content.split('\n').map((line, index) => {
        const lineNum = index + 1;
        const lineIssues = issuesByLine.get(lineNum) || [];
        const hasIssue = lineIssues.length > 0;
        const isCritical = lineIssues.some(i => {
            const sev = i.severity.toLowerCase();
            return sev === 'critical' || sev === 'high' || sev === 'error';
        });

        return (
            <div className={`code-line ${hasIssue ? 'has-issue' : ''} ${isCritical ? 'critical' : ''}`} key={`${index}-${line}`}>
                <span className="line-num">{lineNum}</span>
                <span className="code-content">{line || ' '}</span>
                {hasIssue && (
                    <div className="issue-tooltip">
                        {lineIssues.map((issue, idx) => {
                            const sev = issue.severity.toLowerCase();
                            const isCrit = sev === 'critical' || sev === 'high' || sev === 'error';
                            return (
                                <div key={`${issue.rule_id ?? issue.message}-${idx}`} className="issue-tooltip-item">
                                    <div className="issue-tooltip-header">
                                        <strong>{issue.message}</strong>
                                        <span className={`priority-badge ${isCrit ? 'critical' : 'warning'}`}>{issue.severity}</span>
                                    </div>
                                    {typeof issue.risk === 'number' && <p><strong>Risk:</strong> {issue.risk.toFixed(2)}</p>}
                                    {issue.llm_analysis?.summary && <p><strong>Summary:</strong> <span style={{ fontSize: '0.95em', fontWeight: 'normal' }}>{issue.llm_analysis.summary}</span></p>}
                                    {issue.llm_analysis?.fix && <p><strong>Suggested Fix:</strong> <span style={{ fontSize: '0.95em', fontWeight: 'normal' }}>{issue.llm_analysis.fix}</span></p>}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        );
    });
}

function parseIssueFile(value: string): string {
    const lastColon = value.lastIndexOf(':');
    if (lastColon > -1) {
        const suffix = value.slice(lastColon + 1);
        if (/^\d+$/.test(suffix)) {
            return value.slice(0, lastColon);
        }
    }
    return value;
}

function getIssueLine(value: string): number | null {
    const lastColon = value.lastIndexOf(':');
    if (lastColon === -1) return null;
    const suffix = value.slice(lastColon + 1);
    return /^\d+$/.test(suffix) ? Number(suffix) : null;
}

function sameFilePath(candidate: string | undefined | null, target: string): boolean {
    if (!candidate) return false;
    const normalizedCandidate = parseIssueFile(candidate);
    const candidateName = normalizedCandidate.split('/').pop() ?? normalizedCandidate;
    const targetName = target.split('/').pop() ?? target;
    return normalizedCandidate === target || candidateName === target || candidateName === targetName;
}

function getRiskLabel(probability?: number): 'High' | 'Medium' | 'Low' | '—' {
    if (typeof probability !== 'number') return '—';
    if (probability >= 0.7) return 'High';
    if (probability >= 0.4) return 'Medium';
    return 'Low';
}

function toPercent(value?: number): string {
    return typeof value === 'number' ? `${(value * 100).toFixed(1)}%` : '—';
}

function ModuleAnalysis() {
    const params = useParams<{ id: string; '*': string }>();
    const projectId = params.id;
    const rawModulePath = params['*'];
    const modulePath = rawModulePath ? decodeURIComponent(rawModulePath) : null;
    const { getProjectEntry, setProjectEntry } = useProjectFlow();
    const cachedEntry = projectId ? getProjectEntry(projectId) : null;

    const [prediction, setPrediction] = useState<MlPredictionItem | null>(() => {
        if (!modulePath) return null;
        return cachedEntry?.mlPrediction?.predictions.find((item) => sameFilePath(item.file_path, modulePath)) ?? null;
    });
    const [metric, setMetric] = useState<FileMetrics | null>(() => {
        if (!modulePath) return null;
        return cachedEntry?.metrics?.find((item) => sameFilePath(item.file_path, modulePath)) ?? null;
    });
    const [scaIssues, setScaIssues] = useState<ScaIssue[]>(() => {
        if (!modulePath) return [];
        return (cachedEntry?.scaScan?.issues ?? []).filter((issue) => sameFilePath(issue.file, modulePath));
    });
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
                const cached = getProjectEntry(projectId);
                const [mlResult, metrics, latestScan] = await Promise.all([
                    cached?.mlPrediction ?? predictProject(projectId),
                    cached?.metrics ?? getProjectMetrics(projectId),
                    cached?.scaScan ?? getLatestScan(projectId).catch(() => null),
                ]);

                if (!isMounted) return;

                const matchedPrediction = mlResult.predictions.find((p) => sameFilePath(p.file_path, modulePath)) ?? null;
                const matchedMetric = metrics.find((m) => sameFilePath(m.file_path, modulePath)) ?? null;
                const matchedIssues = (latestScan?.issues ?? []).filter((issue) => sameFilePath(issue.file, modulePath));

                const resolvedFilePath = matchedPrediction?.file_path
                    ?? matchedMetric?.file_path
                    ?? (matchedIssues[0] ? parseIssueFile(matchedIssues[0].file) : null)
                    ?? modulePath;
                setPrediction(matchedPrediction);
                setMetric(matchedMetric);
                setScaIssues(matchedIssues);
                setProjectEntry(projectId, {
                    metrics,
                    mlPrediction: mlResult,
                    ...(latestScan ? {
                        scaScan: latestScan,
                        scaStatus: latestScan.status,
                        scaScanId: latestScan.scan_id ?? latestScan.id ?? cached?.scaScanId ?? null,
                    } : {}),
                });

                try {
                    const file = await getProjectFile(projectId, resolvedFilePath);
                    if (!isMounted) return;
                    setFileContent(file);
                } catch (err: unknown) {
                    if (!isMounted) return;
                    setFileError(err instanceof Error ? err.message : 'Failed to load file content.');
                }

                if (!matchedPrediction && !matchedMetric && matchedIssues.length === 0) {
                    setError('No prediction, metrics, or SCA issues found for this module.');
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
    }, [getProjectEntry, modulePath, projectId, setProjectEntry]);

    const currentMetrics = metric?.metrics_json;
    const displayPath = fileContent?.path ?? prediction?.file_path ?? metric?.file_path ?? modulePath ?? 'Unknown module';
    const displayFileName = displayPath.split('/').pop() ?? displayPath;
    const defectRisk = getRiskLabel(prediction?.defect_probability);
    if (isLoading) {
        return (
            <div className="content-card project-state-card wide">
                <div className="project-state-content">
                    <div className="project-state-icon gear-loading">⚙️</div>
                    <h3>Loading module analysis...</h3>
                    <p className="light-text">Collecting metrics, prediction signals, and static analysis findings for this file.</p>
                </div>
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

            <div className="module-detail-layout">
                <div className="content-card no-padding code-viewer-card module-primary-code-card">
                    <div className="code-header code-viewer-header">
                        <div>
                            <h3>{displayFileName}</h3>
                            <p className="light-text">
                                {displayPath}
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

                    {/* Fallback for binary files or issues without line numbers */}
                    {(!fileError && scaIssues.length > 0) && (() => {
                        const fileLevelIssues = fileContent?.is_binary
                            ? scaIssues
                            : scaIssues.filter(i => getIssueLine(i.file) === null);

                        if (fileLevelIssues.length === 0) return null;

                        return (
                            <div className="file-level-issues-banner">
                                <h4>File-Level Issues ({fileLevelIssues.length})</h4>
                                {fileLevelIssues.map((issue, idx) => {
                                    const sev = issue.severity.toLowerCase();
                                    const isCrit = sev === 'critical' || sev === 'high' || sev === 'error';
                                    return (
                                        <div key={`${issue.rule_id ?? issue.message}-${idx}`} className="file-level-issue-item">
                                            <div className="issue-tooltip-header">
                                                <strong>{issue.message}</strong>
                                                <span className={`priority-badge ${isCrit ? 'critical' : 'warning'}`}>{issue.severity}</span>
                                            </div>
                                            {typeof issue.risk === 'number' && <p><strong>Risk:</strong> {issue.risk.toFixed(2)}</p>}
                                            {issue.llm_analysis?.summary && <p><strong>Summary:</strong> <span style={{ fontSize: '0.95em', fontWeight: 'normal' }}>{issue.llm_analysis.summary}</span></p>}
                                            {issue.llm_analysis?.fix && <p><strong>Suggested Fix:</strong> <span style={{ fontSize: '0.95em', fontWeight: 'normal' }}>{issue.llm_analysis.fix}</span></p>}
                                        </div>
                                    );
                                })}
                            </div>
                        );
                    })()}

                    {!fileError && !fileContent?.is_binary && (
                        <div className="code-viewer module-code-viewer">
                            {renderCodeLines(fileContent?.content ?? 'No source content returned for this file.', scaIssues)}
                        </div>
                    )}
                </div>

                <aside className="module-insights-column">
                    <div className="content-card module-data-card module-combined-card">
                        <div className="card-header-flex">
                            <div>
                                <h3>ML Prediction &amp; Code Metrics</h3>
                                <p className="light-text">Defect prediction and extracted static metrics for this file.</p>
                            </div>
                            <div className="module-detail-badges">
                                <span className={`prediction-badge ${prediction?.is_defective ? 'defective' : 'clean'}`}>
                                    {prediction ? (prediction.is_defective ? 'Defective' : 'Clean') : 'No ML result'}
                                </span>
                                <span className="tag-item">{metric?.status ?? 'No metrics'}</span>
                            </div>
                        </div>
                        <div className="module-ml-strip">
                            <div className="module-data-item">
                                <span>Defect Probability</span>
                                <strong>{toPercent(prediction?.defect_probability)}</strong>
                            </div>
                            <div className="module-data-item">
                                <span>Risk Level</span>
                                <strong>{defectRisk}</strong>
                            </div>
                        </div>
                        <div className="module-metrics-detail-grid">
                            <div className="module-metrics-detail-section">
                                <h4>Lines of Code</h4>
                                <div className="module-detail-kv-grid">
                                    <span>Total</span><span>{currentMetrics?.LOC_TOTAL ?? '—'}</span>
                                    <span>Executable</span><span>{currentMetrics?.LOC_EXECUTABLE ?? '—'}</span>
                                    <span>Comments</span><span>{currentMetrics?.LOC_COMMENTS ?? '—'}</span>
                                    <span>Blank</span><span>{currentMetrics?.LOC_BLANK ?? '—'}</span>
                                </div>
                            </div>
                            <div className="module-metrics-detail-section">
                                <h4>Complexity</h4>
                                <div className="module-detail-kv-grid">
                                    <span>Cyclomatic</span><span>{currentMetrics?.CYCLOMATIC_COMPLEXITY?.toFixed(2) ?? '—'}</span>
                                    <span>Essential</span><span>{currentMetrics?.ESSENTIAL_COMPLEXITY?.toFixed(2) ?? '—'}</span>
                                    <span>Design</span><span>{currentMetrics?.DESIGN_COMPLEXITY?.toFixed(2) ?? '—'}</span>
                                    <span>Branches</span><span>{currentMetrics?.BRANCH_COUNT ?? '—'}</span>
                                </div>
                            </div>
                            <div className="module-metrics-detail-section">
                                <h4>Operators &amp; Operands</h4>
                                <div className="module-detail-kv-grid">
                                    <span>Operators</span><span>{currentMetrics?.NUM_OPERATORS ?? '—'}</span>
                                    <span>Unique Ops</span><span>{currentMetrics?.NUM_UNIQUE_OPERATORS ?? '—'}</span>
                                    <span>Operands</span><span>{currentMetrics?.NUM_OPERANDS ?? '—'}</span>
                                    <span>Unique Opnds</span><span>{currentMetrics?.NUM_UNIQUE_OPERANDS ?? '—'}</span>
                                </div>
                            </div>
                            <div className="module-metrics-detail-section halstead-section">
                                <h4>Halstead Metrics</h4>
                                <div className="module-detail-kv-grid">
                                    <span>Volume</span><span>{currentMetrics?.HALSTEAD_VOLUME?.toFixed(2) ?? '—'}</span>
                                    <span>Difficulty</span><span>{currentMetrics?.HALSTEAD_DIFFICULTY?.toFixed(2) ?? '—'}</span>
                                    <span>Effort</span><span>{currentMetrics?.HALSTEAD_EFFORT?.toFixed(2) ?? '—'}</span>
                                    <span>Error Est.</span><span>{currentMetrics?.HALSTEAD_ERROR_EST?.toFixed(4) ?? '—'}</span>
                                    <span>Prog Time</span><span>{currentMetrics?.HALSTEAD_PROG_TIME?.toFixed(2) ?? '—'}</span>
                                    <span>Level</span><span>{currentMetrics?.HALSTEAD_LEVEL?.toFixed(4) ?? '—'}</span>
                                </div>
                            </div>
                        </div>
                    </div>


                </aside>
            </div>
        </>
    );
}

export default ModuleAnalysis;
