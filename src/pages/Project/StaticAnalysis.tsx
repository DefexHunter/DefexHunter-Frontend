import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useOutletContext, useParams } from 'react-router-dom';
import { FaFileCode } from 'react-icons/fa';
import { runProjectSca } from '../../services/projectService';
import { ApiRequestError, getLatestScan } from '../../services/scaMlService';
import { getApiErrorMessage } from '../../services/apiClient';
import type { ScaIssue, ScaScanResult, ScaStatus } from '../../types';
import type { ProjectOutletContext } from './ProjectLayout';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import { clearCachedScaScanId, getCachedScaScanId, saveCachedScaScanId } from '../../utils/projectFlowCache';
import { isScaScanDisplayReady } from '../../utils/scaReadiness';
import AnalysisFailureState from '../../components/Project/AnalysisFailureState';
import { getAnalysisFailureMessage } from '../../utils/analysisFailures';
import './Project.css';
import Loading from '../../components/common/Loading';

const TERMINAL_STATUSES = new Set<ScaStatus>(['completed', 'failed']);
const SEVERITY_ORDER: Record<string, number> = {
    critical: 5,
    high: 4,
    medium: 3,
    low: 2,
    info: 1,
    error: 1,
    warning: 1,
    note: 1,
};
const SHOW_FUZZY_RISK_INPUTS = false;

const formatScore = (value?: number): string => (typeof value === 'number' ? value.toFixed(2) : '-');

const getCodeIndentStyle = (line: string): CSSProperties => {
    const leadingWhitespace = line.match(/^\s*/)?.[0] ?? '';
    const indentWidth = leadingWhitespace.replace(/\t/g, '    ').length;
    return { '--code-indent': `${indentWidth}ch` } as CSSProperties;
};

const stripLeadingWhitespace = (line: string): string => line.replace(/^\s+/, '') || ' ';

const formatSeverityLabel = (value: string): string => {
    if (!value) return 'Unknown';
    return value.charAt(0).toUpperCase() + value.slice(1);
};

const getScaSeverityClass = (severity: string): 'critical' | 'warning' | 'note' => {
    const level = severity.toLowerCase();
    if (level === 'critical' || level === 'high' || level === 'error') return 'critical';
    if (level === 'warning' || level === 'medium' || level === 'moderate') return 'warning';
    return 'note';
};

const parseIssueFile = (value: string): { filePath: string; line?: number } => {
    const lastColon = value.lastIndexOf(':');
    if (lastColon > -1) {
        const suffix = value.slice(lastColon + 1);
        if (/^\d+$/.test(suffix)) {
            return {
                filePath: value.slice(0, lastColon),
                line: Number(suffix),
            };
        }
    }
    return { filePath: value };
};

function toScaErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof ApiRequestError) {
        if (err.status === 404) return 'Static analysis has not been started for this project yet.';
        return getApiErrorMessage(err, fallback, 'sca');
    }

    return getApiErrorMessage(err, fallback, 'sca');
}


function StaticAnalysis() {
    const { id } = useParams<{ id: string }>();
    const { project, workflowStatus } = useOutletContext<ProjectOutletContext>();
    const { getProjectEntry, setProjectEntry } = useProjectFlow();
    const initialCachedEntry = id ? getProjectEntry(id) : null;

    const [scanId, setScanId] = useState<string | null>(() => initialCachedEntry?.scaScanId ?? null);
    const [scanStatus, setScanStatus] = useState<ScaStatus | null>(() => initialCachedEntry?.scaStatus ?? null);
    const [scanResult, setScanResult] = useState<ScaScanResult | null>(() => initialCachedEntry?.scaScan ?? null);
    const [error, setError] = useState<string | null>(null);
    const [isStarting, setIsStarting] = useState(false);
    const [latestLookupComplete, setLatestLookupComplete] = useState(false);
    const [isScanDataVisible, setIsScanDataVisible] = useState(() => isScaScanDisplayReady(initialCachedEntry?.scaScan));
    const [selectedIssueFile, setSelectedIssueFile] = useState<string | null>(null);
    const [selectedIssueIndex, setSelectedIssueIndex] = useState(0);
    const autoStartAttemptedRef = useRef(false);
    const workflowScaStatus = workflowStatus?.workflow.steps.sca.status;
    const workflowScaError = workflowStatus?.workflow.steps.sca.error_message ?? null;
    const isWorkflowScaActive = Boolean(
        workflowStatus &&
        (workflowScaStatus === 'running' ||
         workflowScaStatus === 'queued' ||
         workflowScaStatus === 'stale' ||
         workflowScaStatus === 'not_started')
    );

    useEffect(() => {
        autoStartAttemptedRef.current = false;
    }, [id]);

    useEffect(() => {
        if (!id) return;

        const scaStep = workflowStatus?.workflow.steps.sca;
        const workflowScaScanId = workflowStatus?.artifacts.latest_sca_scan_id ?? scaStep?.artifact_id ?? null;

        if (isWorkflowScaActive) {
            if (workflowScaScanId) {
                if (scanId !== workflowScaScanId) {
                    setScanId(workflowScaScanId);
                    setScanStatus('running');
                    setScanResult(null);
                }
            } else {
                setScanId(null);
                setScanStatus(null);
                setScanResult(null);
                setLatestLookupComplete(false);
            }
            setSelectedIssueFile(null);
            setSelectedIssueIndex(0);
            return;
        }

        const cachedEntry = getProjectEntry(id);
        if (cachedEntry?.scaScanId && !scanId) {
            setScanId(cachedEntry.scaScanId);
        }
        if (cachedEntry?.scaStatus && !scanStatus) {
            setScanStatus(cachedEntry.scaStatus);
        }
        if (cachedEntry?.scaScan && !scanResult) {
            setScanResult(cachedEntry.scaScan);
        }
        const cachedScanId = getCachedScaScanId(id);
        if (cachedScanId && !scanId) {
            setScanId(cachedScanId);
        }
    }, [getProjectEntry, id, isWorkflowScaActive, scanId, scanResult, scanStatus, workflowStatus]);


    const loadLatestScan = useCallback(async (isMounted: () => boolean): Promise<void> => {
        if (!id) return;

        setError(null);

        if (isWorkflowScaActive) {
            setLatestLookupComplete(false);
            return;
        }

        // If we already have a scanId (from context or localStorage), skip discovery.
        if (scanId) {
            setLatestLookupComplete(true);
            return;
        }

        // Try /sca/latest to recover an existing scan for this project.
        try {
            const latest = await getLatestScan(id);
            if (!isMounted()) return;

            if (latest) {
                const latestScanId = latest.scan_id ?? latest.id;
                if (latestScanId) {
                    setScanId(latestScanId);
                    setScanResult(latest);
                    setScanStatus(latest.status);
                    saveCachedScaScanId(id, latestScanId);
                    setProjectEntry(id, {
                        scaScanId: latestScanId,
                        scaStatus: latest.status,
                        scaScan: latest,
                    });
                    return;
                }
            }
        } catch {
            if (!isMounted()) return;
            setLatestLookupComplete(false);
            setError('Could not check for an existing static analysis scan. Retry before starting a new scan.');
            return;
        }

        if (!isMounted()) return;
        setLatestLookupComplete(true);
    }, [id, isWorkflowScaActive, scanId, setProjectEntry]);

    useEffect(() => {
        let isMounted = true;

        void loadLatestScan(() => isMounted);
        return () => {
            isMounted = false;
        };
    }, [loadLatestScan]);

    useEffect(() => {
        if (!id || !scanId) return;

        let active = true;
        let timer: ReturnType<typeof setTimeout> | null = null;

        const poll = async (): Promise<void> => {
            try {
                const result = await getLatestScan(id);
                if (!active) return;

                if (!result) {
                    timer = setTimeout(() => {
                        void poll();
                    }, 3000);
                    return;
                }

                const latestScanId = result.scan_id ?? result.id ?? scanId;

                setScanResult(result);
                setScanStatus(result.status);
                setScanId(latestScanId);
                setProjectEntry(id, {
                    scaScanId: latestScanId,
                    scaStatus: result.status,
                    scaScan: result,
                });
                const issues = result.issues ?? [];
                const firstIssueFile = issues[0]?.file ? parseIssueFile(issues[0].file).filePath : null;
                setSelectedIssueFile((current) => current ?? firstIssueFile);
                setSelectedIssueIndex((current) => (current < 0 ? 0 : current));
                saveCachedScaScanId(id, latestScanId);
                if (!TERMINAL_STATUSES.has(result.status) || (result.status === 'completed' && !isScaScanDisplayReady(result))) {
                    timer = setTimeout(() => {
                        void poll();
                    }, 3000);
                }
            } catch (err: unknown) {
                if (!active) return;
                if (err instanceof ApiRequestError && err.status === 404) {
                    clearCachedScaScanId(id);
                    setScanId(null);
                    setScanStatus(null);
                    setScanResult(null);
                    setProjectEntry(id, {
                        scaScanId: null,
                        scaStatus: null,
                        scaScan: null,
                    });
                }
                setError(toScaErrorMessage(err, 'Failed to poll scan status.'));
            }
        };

        void poll();
        return () => {
            active = false;
            if (timer) clearTimeout(timer);
        };
    }, [id, scanId, setProjectEntry]);

    const sortedIssues = useMemo(() => {
        const issues = [...(scanResult?.issues ?? [])];
        return issues.sort((a, b) => {
            const riskA = a.risk ?? -1;
            const riskB = b.risk ?? -1;
            if (riskA !== riskB) return riskB - riskA;

            const sevA = SEVERITY_ORDER[a.severity.toLowerCase()] ?? 0;
            const sevB = SEVERITY_ORDER[b.severity.toLowerCase()] ?? 0;
            return sevB - sevA;
        });
    }, [scanResult?.issues]);

    const groupedIssues = useMemo(() => {
        const map = new Map<string, ScaIssue[]>();
        sortedIssues.forEach((issue) => {
            const normalizedFile = parseIssueFile(issue.file).filePath;
            const existing = map.get(normalizedFile) ?? [];
            existing.push(issue);
            map.set(normalizedFile, existing);
        });
        return map;
    }, [sortedIssues]);

    const firstIssueFile = useMemo(() => {
        const firstIssue = sortedIssues[0];
        return firstIssue ? parseIssueFile(firstIssue.file).filePath : null;
    }, [sortedIssues]);

    useEffect(() => {
        if (!firstIssueFile) {
            if (selectedIssueFile) {
                setSelectedIssueFile(null);
            }
            return;
        }

        if (!selectedIssueFile || !groupedIssues.has(selectedIssueFile)) {
            setSelectedIssueFile(firstIssueFile);
            setSelectedIssueIndex(0);
        }
    }, [firstIssueFile, groupedIssues, selectedIssueFile]);

    const selectedIssues = selectedIssueFile
        ? groupedIssues.get(selectedIssueFile) ?? []
        : [];

    useEffect(() => {
        if (selectedIssueIndex >= selectedIssues.length) {
            setSelectedIssueIndex(0);
        }
    }, [selectedIssueIndex, selectedIssues.length]);

    const selectedIssue = selectedIssues[selectedIssueIndex] ?? selectedIssues[0] ?? null;

    const severityCounts = useMemo(() => {
        if (scanResult?.statistics?.by_severity) {
            const normalized: Record<string, number> = {};
            Object.entries(scanResult.statistics.by_severity).forEach(([key, value]) => {
                normalized[key.toLowerCase()] = value;
            });
            return normalized;
        }

        const counts: Record<string, number> = {};
        sortedIssues.forEach((issue) => {
            const key = issue.severity.toLowerCase();
            counts[key] = (counts[key] ?? 0) + 1;
        });
        return counts;
    }, [sortedIssues, scanResult?.statistics?.by_severity]);

    const severityKeys = useMemo(() => {
        const preferred = ['critical', 'high', 'medium', 'low', 'info', 'error', 'warning', 'note'];
        const existing = preferred.filter((key) => typeof severityCounts[key] === 'number');
        const extra = Object.keys(severityCounts).filter((key) => !preferred.includes(key));
        return [...existing, ...extra];
    }, [severityCounts]);


    const fuzzyInputs = scanResult?.fuzzy_inputs;
    const fuzzyProjectSummary = fuzzyInputs?.project_summary;
    const perFileFuzzy = fuzzyInputs?.per_file ?? null;
    const alertSeverity = typeof fuzzyInputs?.alert_severity === 'number'
        ? fuzzyInputs.alert_severity
        : fuzzyInputs?.severity_score;
    const securitySeverity = typeof fuzzyInputs?.security_severity === 'number'
        ? fuzzyInputs.security_severity
        : fuzzyInputs?.security_score;
    const isScanDisplayReady = isScaScanDisplayReady(scanResult);
    const isScanContentReady = isScanDisplayReady && isScanDataVisible;
    const isWaitingForCompletedScanDetails = scanResult?.status === 'completed' && !isScanDisplayReady;
    const isScanInProgress = isStarting
        || Boolean(scanStatus && !TERMINAL_STATUSES.has(scanStatus))
        || isWaitingForCompletedScanDetails
        || (isScanDisplayReady && !isScanDataVisible);
    const hasScanIssues = isScanContentReady && sortedIssues.length > 0;
    const isCleanCompletedScan = isScanContentReady && !hasScanIssues;
    const scanFailureMessage = scanResult?.status === 'failed' || workflowScaStatus === 'failed'
        ? getAnalysisFailureMessage(
            'Static analysis failed for this repository.',
            scanResult?.error_message,
            scanResult?.error_details?.message,
            scanResult?.error_details?.detail,
            workflowScaError,
        )
        : null;

    useEffect(() => {
        if (!isScanDisplayReady) {
            setIsScanDataVisible(false);
            return;
        }

        const timer = window.setTimeout(() => {
            setIsScanDataVisible(true);
        }, 100);
        return () => window.clearTimeout(timer);
    }, [isScanDisplayReady]);

    const handleStartScan = useCallback(async (): Promise<void> => {
        if (!id) {
            setError('Project ID is required to start a scan.');
            return;
        }
        setIsStarting(true);
        setError(null);
        try {
            const response = await runProjectSca(id);
            setScanId(response.scan_id);
            setScanStatus(response.status);
            setScanResult(null);
            setSelectedIssueFile(null);
            setSelectedIssueIndex(0);
            if (id) {
                saveCachedScaScanId(id, response.scan_id);
                setProjectEntry(id, {
                    scaScanId: response.scan_id,
                    scaStatus: response.status,
                    scaScan: null,
                });
            }
        } catch (err: unknown) {
            setError(toScaErrorMessage(err, 'Failed to start scan.'));
        } finally {
            setIsStarting(false);
        }
    }, [id, setProjectEntry]);

    useEffect(() => {
        if (!id || !latestLookupComplete || scanId || scanResult || isStarting || autoStartAttemptedRef.current) return;
        autoStartAttemptedRef.current = true;
        void handleStartScan();
    }, [handleStartScan, id, isStarting, latestLookupComplete, scanId, scanResult]);

    return (
        <>
                <div className="static-analysis-header">
                    <div className="static-analysis-title">
                        <h2 className="breadcrumb-title">Code Static Analysis</h2>
                        <p className="breadcrumb-repo">
                            CodeQL-powered security and code quality findings across repository files{project.repo_full_name ? ` in ${project.repo_full_name}` : ''}.
                        </p>
                    </div>
                    <div className="static-analysis-status-strip">
                        {isScanContentReady && severityKeys.map((key) => (
                            <span
                                key={key}
                                className={`priority-badge ${getScaSeverityClass(key)}`}
                            >
                                {formatSeverityLabel(key)}: {severityCounts[key] ?? 0}
                            </span>
                        ))}
                    </div>
                </div>

                {error && <p className="error-text" style={{ marginBottom: '1rem' }}>{error}</p>}

                {!isScanInProgress && scanFailureMessage && (
                    <AnalysisFailureState title="Static analysis failed" message={scanFailureMessage} />
                )}

                {!scanFailureMessage && !scanResult && !isScanInProgress && (
                    <div className="content-card project-state-card">
                        <Loading 
                            message={!scanId ? "Starting static code analysis…" : "Checking static code analysis status…"} 
                            fullscreen={false} 
                        />
                    </div>
                )}

                {isScanInProgress && (
                    <div className="content-card project-state-card">
                        <Loading message="Running static code analysis…" fullscreen={false} />
                    </div>
                )}

                {!scanFailureMessage && !isScanInProgress && isCleanCompletedScan && (
                    <div className="content-card static-analysis-empty-card">
                        <div className="empty-state-icon">✓</div>
                        <div>
                            <h3>No issues found in project</h3>
                            <p className="light-text">
                                Static code analysis completed and did not report any issues for this repository.
                            </p>
                        </div>
                    </div>
                )}

                {!scanFailureMessage && !isScanInProgress && hasScanIssues && (
                <div className="analysis-layout-split">
                    <div className="analysis-left-col">
                        <div className="content-card no-padding static-analysis-code-card">
                            <div className="code-header">
                                <span>
                                    {selectedIssueFile ?? 'No file selected'}
                                    {selectedIssue && selectedIssues.length > 1 ? ` • Issue ${selectedIssueIndex + 1} of ${selectedIssues.length}` : ''}
                                </span>
                                <div className={`issue-code-controls ${selectedIssues.length > 1 ? '' : 'hidden'}`} aria-label="Issue code navigation">
                                    <button
                                        type="button"
                                        onClick={() => setSelectedIssueIndex((current) => Math.max(0, current - 1))}
                                        disabled={selectedIssues.length <= 1 || selectedIssueIndex === 0}
                                    >
                                        Previous
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setSelectedIssueIndex((current) => Math.min(selectedIssues.length - 1, current + 1))}
                                        disabled={selectedIssues.length <= 1 || selectedIssueIndex >= selectedIssues.length - 1}
                                    >
                                        Next
                                    </button>
                                </div>
                            </div>
                            <div className="code-viewer">
                                {(selectedIssue?.code ?? 'No snippet available for selected issue.')
                                    .split('\n')
                                    .slice(0, 15)
                                    .map((line, index) => (
                                        <div className="code-line" key={`${index}-${line}`}>
                                            <span className="line-num">{index + 1}</span>
                                            <span className="code-content" style={getCodeIndentStyle(line)}>
                                                {stripLeadingWhitespace(line)}
                                            </span>
                                        </div>
                                    ))}
                            </div>
                        </div>
                    </div>

                    <div className="analysis-right-col">

                        <div className="content-card static-analysis-issues-card">
                            <div className="issues-explorer-header">
                                <h3>Issues Explorer</h3>
                                <span className="tag-item">{groupedIssues.size} files</span>
                            </div>
                            <div className="file-tree issues-explorer-tree">
                                {Array.from(groupedIssues.entries()).map(([file, issues]) => (
                                    <button
                                        key={file}
                                        className={`tree-item file ${selectedIssueFile === file ? 'active' : ''}`}
                                        style={{ width: '100%', textAlign: 'left' }}
                                        onClick={() => {
                                            setSelectedIssueFile(file);
                                            setSelectedIssueIndex(0);
                                        }}
                                    >
                                        <span className="issue-explorer-file-name">
                                            <FaFileCode aria-hidden="true" />
                                            <span>{file.split('/').pop() ?? file}</span>
                                        </span>
                                        <span className="risk-text">{issues.length} issues</span>
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className={`static-analysis-detail-row ${SHOW_FUZZY_RISK_INPUTS ? '' : 'without-fuzzy'}`}>
                        <div className="content-card static-analysis-detected-card">
                            <div className="card-header-flex" style={{ marginBottom: '1rem' }}>
                                <h3>Detected Issues &amp; Suggested Fixes</h3>
                            </div>
                            {selectedIssue ? (() => {
                                const issue = selectedIssue;
                                const severityClass = getScaSeverityClass(issue.severity);
                                const issueFile = parseIssueFile(issue.file);
                                return (
                                    <div className={`issue-card ${severityClass}`}>
                                        <div className="issue-header">
                                            <strong className="issue-title">{issue.message}</strong>
                                            <span className={`priority-badge ${severityClass}`}>
                                                {issue.severity}
                                            </span>
                                        </div>
                                        {typeof issue.risk === 'number' && <div className="issue-loc issue-risk">Risk: {issue.risk.toFixed(2)}</div>}
                                        {issue.llm_analysis?.summary && (
                                            <div className="issue-summary">
                                                {issue.llm_analysis.summary}
                                            </div>
                                        )}
                                        {issue.llm_analysis?.fix && (
                                            <div className="issue-fix">
                                                <strong>Suggested Fix</strong>
                                                <span>{issue.llm_analysis.fix}</span>
                                            </div>
                                        )}
                                        {issueFile.line && (
                                            <div className="issue-loc issue-line">
                                                📍 Line {issueFile.line}
                                            </div>
                                        )}
                                    </div>
                                );
                            })() : <p className="light-text">No issues selected.</p>}
                        </div>

                        {SHOW_FUZZY_RISK_INPUTS && (
                        <div className="content-card static-analysis-fuzzy-card">
                            <div className="card-header-flex" style={{ marginBottom: '1rem' }}>
                                <h3>Fuzzy Risk Inputs</h3>
                            </div>
                            <div className="stat-row"><span>Alert Severity</span><strong>{formatScore(alertSeverity)}</strong></div>
                            <div className="stat-row"><span>Security Severity</span><strong>{formatScore(securitySeverity)}</strong></div>
                            <div className="stat-row"><span>Max Alert Severity</span><strong>{formatScore(fuzzyProjectSummary?.max_alert_severity)}</strong></div>
                            <div className="stat-row"><span>Max Security Severity</span><strong>{formatScore(fuzzyProjectSummary?.max_security_severity)}</strong></div>
                            <div className="stat-row"><span>Alert Affected Files</span><strong>{fuzzyProjectSummary?.alert_affected_file_count ?? '-'}</strong></div>
                            <div className="stat-row"><span>Security Affected Files</span><strong>{fuzzyProjectSummary?.security_affected_file_count ?? '-'}</strong></div>
                            {typeof fuzzyInputs?.error_ratio === 'number' && (
                                <div className="stat-row"><span>Error Ratio</span><strong>{formatScore(fuzzyInputs.error_ratio)}</strong></div>
                            )}
                            {typeof fuzzyInputs?.warning_ratio === 'number' && (
                                <div className="stat-row"><span>Warning Ratio</span><strong>{formatScore(fuzzyInputs.warning_ratio)}</strong></div>
                            )}
                            <div className="stat-row" style={{ border: 'none' }}><span>Per-file entries</span><strong>{perFileFuzzy ? Object.keys(perFileFuzzy).length : '-'}</strong></div>
                        </div>
                        )}
                    </div>
                </div>
                )}
        </>
    );
}

export default StaticAnalysis;
