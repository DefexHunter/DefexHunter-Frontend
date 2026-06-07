import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useParams } from 'react-router-dom';
import { FaFileCode } from 'react-icons/fa';
import { getProject } from '../../services/projectService';
import { ApiRequestError, getLatestScan, getScaScan, startScaScan } from '../../services/scaMlService';
import type { ScaIssue, ScaScanResult, ScaStatus } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import { clearCachedScaScanId, getCachedScaScanId, saveCachedScaScanId } from '../../utils/projectFlowCache';
import { isScaScanDisplayReady } from '../../utils/scaReadiness';
import './Project.css';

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
        if (err.status === 404) return 'Scan not found. Start a new scan for this project.';
        if (err.status === 422) return 'Invalid scan payload. Check source URL and selected language.';
        if ([502, 503, 504].includes(err.status)) return 'SCA service is temporarily unavailable. Please retry shortly.';
        return err.message;
    }

    return err instanceof Error ? err.message : fallback;
}

function buildGitHubRepoSource(repoFullName: string): string {
    return `https://github.com/${repoFullName}`;
}

function withProjectBranchIfGitHub(source: string, repoFullName: string): string {
    const trimmed = source.trim();
    const repoBase = `https://github.com/${repoFullName}`;
    if (!trimmed.startsWith(repoBase)) return trimmed;

    // Always send plain repo URL (no /tree/<branch>) for backend-side source resolution.
    return buildGitHubRepoSource(repoFullName);
}

function StaticAnalysis() {
    const { id } = useParams<{ id: string }>();
    const { getProjectEntry, setProjectEntry } = useProjectFlow();
    const initialCachedEntry = id ? getProjectEntry(id) : null;
    const [projectRepo, setProjectRepo] = useState<string>('');
    const [projectBranch, setProjectBranch] = useState<string>('');
    const [sourceUrl, setSourceUrl] = useState('');

    const [scanId, setScanId] = useState<string | null>(() => initialCachedEntry?.scaScanId ?? null);
    const [scanStatus, setScanStatus] = useState<ScaStatus | null>(() => initialCachedEntry?.scaStatus ?? null);
    const [scanResult, setScanResult] = useState<ScaScanResult | null>(() => initialCachedEntry?.scaScan ?? null);
    const [error, setError] = useState<string | null>(null);
    const [isStarting, setIsStarting] = useState(false);
    const [latestLookupComplete, setLatestLookupComplete] = useState(false);
    const [selectedIssueFile, setSelectedIssueFile] = useState<string | null>(null);
    const [selectedIssueIndex, setSelectedIssueIndex] = useState(0);

    useEffect(() => {
        if (!id) return;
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
        if (cachedScanId) {
            setScanId(cachedScanId);
        }
    }, [getProjectEntry, id, scanId, scanResult, scanStatus]);

    useEffect(() => {
        if (!projectRepo || !projectBranch) return;
        setSourceUrl(buildGitHubRepoSource(projectRepo));
    }, [projectRepo, projectBranch]);

    useEffect(() => {
        if (!id) return;

        let isMounted = true;
        const load = async (): Promise<void> => {
            setError(null);

            try {
                const project = await getProject(id);
                if (!isMounted) return;

                setProjectRepo(project.repo_full_name);
                setProjectBranch(project.branch);
                setSourceUrl(buildGitHubRepoSource(project.repo_full_name));
            } catch (err: unknown) {
                if (!isMounted) return;
                setError(toScaErrorMessage(err, 'Failed to load project details.'));
            }

            // If we already have a scanId (from context or localStorage), skip discovery.
            if (scanId) {
                setLatestLookupComplete(true);
                return;
            }

            // Try /sca/latest to recover an existing scan for this project.
            try {
                const latest = await getLatestScan(id);
                if (!isMounted) return;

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
                if (!isMounted) return;
                setLatestLookupComplete(false);
                setError('Could not check for an existing static analysis scan. Retry before starting a new scan.');
                return;
            }

            if (!isMounted) return;
            setLatestLookupComplete(true);
        };

        void load();
        return () => {
            isMounted = false;
        };
    }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
        if (!scanId) return;

        let active = true;
        let timer: ReturnType<typeof setTimeout> | null = null;

        const poll = async (): Promise<void> => {
            try {
                const result = await getScaScan(scanId);
                if (!active) return;

                setScanResult(result);
                setScanStatus(result.status);
                if (id) {
                    setProjectEntry(id, {
                        scaScanId: scanId,
                        scaStatus: result.status,
                        scaScan: result,
                    });
                }
                const issues = result.issues ?? [];
                const firstIssueFile = issues[0]?.file ? parseIssueFile(issues[0].file).filePath : null;
                setSelectedIssueFile((current) => current ?? firstIssueFile);
                setSelectedIssueIndex((current) => (current < 0 ? 0 : current));
                if (id) {
                    saveCachedScaScanId(id, scanId);
                }
                if (!TERMINAL_STATUSES.has(result.status) || (result.status === 'completed' && !isScaScanDisplayReady(result))) {
                    timer = setTimeout(() => {
                        void poll();
                    }, 3000);
                }
            } catch (err: unknown) {
                if (!active) return;
                if (id && err instanceof ApiRequestError && err.status === 404) {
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
    const isWaitingForCompletedScanDetails = scanResult?.status === 'completed' && !isScanDisplayReady;
    const isScanInProgress = isStarting
        || Boolean(scanStatus && !TERMINAL_STATUSES.has(scanStatus))
        || isWaitingForCompletedScanDetails;
    const hasScanIssues = isScanDisplayReady && sortedIssues.length > 0;
    const isCleanCompletedScan = isScanDisplayReady && !hasScanIssues;

    const handleStartScan = useCallback(async (): Promise<void> => {
        const rawSource = sourceUrl.trim();
        if (!rawSource) {
            setError('Source URL is required.');
            return;
        }
        setIsStarting(true);
        setError(null);
        try {
            const normalizedSource = withProjectBranchIfGitHub(rawSource, projectRepo);
            const sourceType = normalizedSource.startsWith('https://github.com/') ? 'github' : 'auto';
            const response = await startScaScan({
                source: normalizedSource,
                source_type: sourceType,
                language: null,
                enable_llm: true,
                llm_workers: 2,
            });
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
    }, [id, projectRepo, setProjectEntry, sourceUrl]);

    useEffect(() => {
        if (!id || !projectRepo || !sourceUrl) return;
        if (scanId || isStarting) return;
        if (!latestLookupComplete) return;
        void handleStartScan();
    }, [handleStartScan, id, isStarting, latestLookupComplete, projectRepo, scanId, sourceUrl]);

    return (
        <>
                <div className="static-analysis-header">
                    <div className="static-analysis-title">
                        <h2 className="breadcrumb-title">Code Static Analysis</h2>
                        <p className="breadcrumb-repo">{projectRepo || 'Real-time code quality and security analysis'}</p>
                    </div>
                    <div className="static-analysis-status-strip">
                        {isScanInProgress && <span className="tag-item">Scanning...</span>}
                        {isScanDisplayReady && severityKeys.map((key) => (
                            <span
                                key={key}
                                className={`priority-badge ${
                                    key === 'critical' || key === 'high' || key === 'error' ? 'critical' : 'warning'
                                }`}
                            >
                                {formatSeverityLabel(key)}: {severityCounts[key] ?? 0}
                            </span>
                        ))}
                    </div>
                </div>

                {error && <p className="error-text" style={{ marginBottom: '1rem' }}>{error}</p>}
                {scanResult?.status === 'failed' && scanResult.error_message && (
                    <p className="error-text" style={{ marginBottom: '1rem' }}>{scanResult.error_message}</p>
                )}

                {isScanInProgress && (
                    <div className="content-card static-analysis-progress-card">
                        <div className="gear-loading static-analysis-gear">⚙️</div>
                        <div>
                            <h3>Running static code analysis...</h3>
                            <p className="light-text">
                                Scanning repository files and enriching detected issues.
                            </p>
                        </div>
                    </div>
                )}

                {!isScanInProgress && isCleanCompletedScan && (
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

                {!isScanInProgress && hasScanIssues && (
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
                                const level = issue.severity.toLowerCase();
                                const isCritical = level === 'critical' || level === 'high' || level === 'error';
                                const issueFile = parseIssueFile(issue.file);
                                return (
                                    <div className={`issue-card ${isCritical ? 'critical' : 'warning'}`}>
                                        <div className="issue-header">
                                            <strong className="issue-title">{issue.message}</strong>
                                            <span className={`priority-badge ${isCritical ? 'critical' : 'warning'}`}>
                                                {issue.severity}
                                            </span>
                                        </div>
                                        {typeof issue.risk === 'number' && <div className="issue-loc" style={{ marginBottom: '0.5rem' }}>Risk: {issue.risk.toFixed(2)}</div>}
                                        {issue.llm_analysis?.summary && (
                                            <div className="issue-summary" style={{ marginTop: '0.75rem', marginBottom: '0.5rem', color: 'var(--text-main)', lineHeight: '1.5' }}>
                                                <strong>Summary:</strong> <span style={{ fontSize: '0.9rem', fontWeight: 'normal' }}>{issue.llm_analysis.summary}</span>
                                            </div>
                                        )}
                                        {issue.llm_analysis?.fix && (
                                            <div className="issue-fix" style={{ marginBottom: '0.75rem', color: 'var(--text-main)', lineHeight: '1.5' }}>
                                                <strong>Suggested Fix:</strong> <span style={{ fontSize: '0.9rem', fontWeight: 'normal' }}>{issue.llm_analysis.fix}</span>
                                            </div>
                                        )}
                                        {issueFile.line && (
                                            <div className="issue-loc" style={{ marginTop: 'auto', borderTop: '1px solid var(--border)', paddingTop: '0.75rem', fontSize: '0.85rem' }}>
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
