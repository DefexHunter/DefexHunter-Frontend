import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import ProjectTabs from '../../components/Project/ProjectTabs';
import Sidebar from '../../components/layout/Sidebar';
import { getProject } from '../../services/projectService';
import { ApiRequestError, cancelScaScan, getLatestScan, getScaScan, startScaScan } from '../../services/scaMlService';
import type { ScaIssue, ScaScanResult, ScaStatus } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import './Project.css';

const TERMINAL_STATUSES = new Set<ScaStatus>(['completed', 'failed']);
const SCAN_CACHE_KEY = 'defexhunter:sca:last-scan:v1';
const SCAN_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7;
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

const formatScore = (value?: number): string => (typeof value === 'number' ? value.toFixed(2) : '-');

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

type CachedScanEntry = {
    scanId: string;
    updatedAt: number;
};

type CachedScanMap = Record<string, CachedScanEntry>;

function readScanCache(): CachedScanMap {
    try {
        const raw = localStorage.getItem(SCAN_CACHE_KEY);
        if (!raw) return {};

        const parsed = JSON.parse(raw) as CachedScanMap;
        const now = Date.now();
        const validEntries = Object.entries(parsed).filter(([, value]) => (
            typeof value.scanId === 'string'
            && value.scanId.length > 0
            && typeof value.updatedAt === 'number'
            && now - value.updatedAt <= SCAN_CACHE_TTL_MS
        ));

        return Object.fromEntries(validEntries);
    } catch {
        return {};
    }
}

function writeScanCache(cache: CachedScanMap): void {
    try {
        localStorage.setItem(SCAN_CACHE_KEY, JSON.stringify(cache));
    } catch {
        // Ignore storage quota errors and keep runtime flow working.
    }
}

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
    const [projectRepo, setProjectRepo] = useState<string>('');
    const [projectBranch, setProjectBranch] = useState<string>('');
    const [sourceUrl, setSourceUrl] = useState('');

    const [scanId, setScanId] = useState<string | null>(null);
    const [scanStatus, setScanStatus] = useState<ScaStatus | null>(null);
    const [scanResult, setScanResult] = useState<ScaScanResult | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [isStarting, setIsStarting] = useState(false);
    const [selectedIssueFile, setSelectedIssueFile] = useState<string | null>(null);

    const saveScanIdForProject = (projectId: string, value: string): void => {
        const cache = readScanCache();
        cache[projectId] = {
            scanId: value,
            updatedAt: Date.now(),
        };
        writeScanCache(cache);
    };

    const clearScanIdForProject = (projectId: string): void => {
        const cache = readScanCache();
        if (!cache[projectId]) return;
        delete cache[projectId];
        writeScanCache(cache);
    };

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
        const cache = readScanCache();
        const cachedScan = cache[id];
        if (cachedScan?.scanId) {
            setScanId(cachedScan.scanId);
        }
    }, [getProjectEntry, id, scanId, scanResult, scanStatus]);

    useEffect(() => {
        if (!projectRepo || !projectBranch) return;
        setSourceUrl(buildGitHubRepoSource(projectRepo));
    }, [projectRepo, projectBranch]);

    const statusText: Record<ScaStatus, string> = {
        queued: 'Waiting in queue',
        fetching: 'Fetching source',
        detecting: 'Detecting project language',
        analyzing: 'Running static analysis',
        parsing: 'Parsing findings',
        enriching: 'Enriching with AI analysis',
        running: 'Scanning in progress',
        completed: 'Scan complete',
        failed: 'Scan failed',
    };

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
            if (scanId) return;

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
                        saveScanIdForProject(id, latestScanId);
                        setProjectEntry(id, {
                            scaScanId: latestScanId,
                            scaStatus: latest.status,
                            scaScan: latest,
                        });
                        return;
                    }
                }
            } catch {
                // /sca/latest failed — fall through to auto-start.
            }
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
                if (id) {
                    saveScanIdForProject(id, scanId);
                }
                if (!TERMINAL_STATUSES.has(result.status)) {
                    timer = setTimeout(() => {
                        void poll();
                    }, 3000);
                }
            } catch (err: unknown) {
                if (!active) return;
                if (id && err instanceof ApiRequestError && err.status === 404) {
                    clearScanIdForProject(id);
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

    const selectedIssues = selectedIssueFile
        ? groupedIssues.get(selectedIssueFile) ?? []
        : [];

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

    const categoryCounts = scanResult?.statistics?.by_category ?? {};
    const tagCounts = scanResult?.statistics?.by_tag ?? {};
    const fuzzyInputs = scanResult?.fuzzy_inputs;
    const fuzzyProjectSummary = fuzzyInputs?.project_summary;
    const perFileFuzzy = fuzzyInputs?.per_file ?? null;
    const alertSeverity = typeof fuzzyInputs?.alert_severity === 'number'
        ? fuzzyInputs.alert_severity
        : fuzzyInputs?.severity_score;
    const securitySeverity = typeof fuzzyInputs?.security_severity === 'number'
        ? fuzzyInputs.security_severity
        : fuzzyInputs?.security_score;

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
            if (id) {
                saveScanIdForProject(id, response.scan_id);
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
        void handleStartScan();
    }, [handleStartScan, id, isStarting, projectRepo, scanId, sourceUrl]);

    const handleCancelScan = async (): Promise<void> => {
        if (!scanId) return;
        try {
            await cancelScaScan(scanId);
            setScanStatus(null);
            setScanId(null);
            setScanResult(null);
            setSelectedIssueFile(null);
            if (id) {
                clearScanIdForProject(id);
                setProjectEntry(id, {
                    scaScanId: null,
                    scaStatus: null,
                    scaScan: null,
                });
            }
        } catch (err: unknown) {
            setError(toScaErrorMessage(err, 'Failed to cancel scan.'));
        }
    };

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <div className="project-breadcrumb-row">
                    <div className="breadcrumb-box">
                        <div className="repo-icon"></div>
                        <div>
                            <h2 className="breadcrumb-title">Code Static Analysis</h2>
                            <p className="breadcrumb-repo">{projectRepo || 'Real-time code quality and security analysis'}</p>
                        </div>
                    </div>
                    <div className="header-controls" style={{ gap: '0.5rem' }}>
                        <button className="btn-outline-sm" onClick={() => { void handleCancelScan(); }} disabled={!scanId || scanStatus === 'completed' || scanStatus === 'failed'}>
                            Cancel
                        </button>
                        {isStarting && (
                            <span className="tag-item">Starting scan...</span>
                        )}
                    </div>
                </div>

                <ProjectTabs />

                <div className="content-card" style={{ marginBottom: '1rem' }}>
                    <div className="card-header-flex" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
                        <div className="input" style={{ minWidth: 280, display: 'flex', alignItems: 'center' }}>
                            {sourceUrl || 'https://github.com/owner/repo'}
                        </div>
                        {scanStatus && (
                            <span className="tag-item">{statusText[scanStatus]}</span>
                        )}
                    </div>
                    {scanResult?.progress && <p className="light-text" style={{ marginTop: '0.5rem' }}>{scanResult.progress}</p>}
                    {error && <p className="error-text" style={{ marginTop: '0.75rem' }}>{error}</p>}
                    {scanResult?.status === 'failed' && scanResult.error_message && (
                        <p className="error-text" style={{ marginTop: '0.5rem' }}>{scanResult.error_message}</p>
                    )}
                </div>

                <div className="analysis-layout-split">
                    <div className="analysis-left-col">
                        <div className="content-card">
                            <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                                <h3>File Explorer</h3>
                                <span className="tag-item">{groupedIssues.size} files</span>
                            </div>
                            <div className="file-tree">
                                {Array.from(groupedIssues.entries()).map(([file, issues]) => (
                                    <button
                                        key={file}
                                        className={`tree-item file ${selectedIssueFile === file ? 'active' : ''}`}
                                        style={{ width: '100%', textAlign: 'left' }}
                                        onClick={() => setSelectedIssueFile(file)}
                                    >
                                        <span style={{ marginRight: 'auto' }}>📄 {file.split('/').pop() ?? file}</span>
                                        <span className="risk-text">{issues.length} issues</span>
                                    </button>
                                ))}
                                {groupedIssues.size === 0 && (
                                    <p className="light-text">No files yet. Start a scan to view findings.</p>
                                )}
                            </div>
                        </div>

                        <div className="content-card no-padding">
                            <div className="code-header">
                                <span>{selectedIssueFile ?? 'No file selected'}</span>
                            </div>
                            <div className="code-viewer">
                                {(selectedIssues[0]?.code ?? 'No snippet available for selected issue.')
                                    .split('\n')
                                    .slice(0, 15)
                                    .map((line, index) => (
                                        <div className="code-line" key={`${index}-${line}`}>
                                            <span className="line-num">{index + 1}</span>
                                            <span className="code-content">{line}</span>
                                        </div>
                                    ))}
                            </div>
                        </div>
                    </div>

                    <div className="analysis-right-col">
                        <div className="content-card">
                            <div className="card-header-flex" style={{ marginBottom: '1rem' }}>
                                <h3>Scan Summary</h3>
                                <div className="score-badge">{scanResult?.total_issues ?? sortedIssues.length} issues</div>
                            </div>
                            {severityKeys.length === 0 && (
                                <div className="stat-row"><span>Findings</span><strong>0</strong></div>
                            )}
                            {severityKeys.map((key) => (
                                <div className="stat-row" key={key}>
                                    <span>{formatSeverityLabel(key)}</span>
                                    <strong>{severityCounts[key] ?? 0}</strong>
                                </div>
                            ))}
                            <div className="stat-row"><span>Categories</span><strong>{Object.keys(categoryCounts).length}</strong></div>
                            <div className="stat-row"><span>Tags</span><strong>{Object.keys(tagCounts).length}</strong></div>
                            <div className="stat-row" style={{ border: 'none' }}><span>Status</span><strong>{scanStatus ?? 'idle'}</strong></div>
                        </div>

                        <div className="content-card">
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

                        <div className="content-card">
                            <div className="card-header-flex" style={{ marginBottom: '1rem' }}>
                                <h3>Detected Issues</h3>
                                <span className="risk-text-bg">{selectedIssues.length} in file</span>
                            </div>
                            {selectedIssues.slice(0, 6).map((issue, idx) => {
                                const level = issue.severity.toLowerCase();
                                const isCritical = level === 'critical' || level === 'high' || level === 'error';
                                const issueFile = parseIssueFile(issue.file);
                                return (
                                    <div key={`${issue.file}-${idx}`} className={`issue-card ${isCritical ? 'critical' : 'warning'}`}>
                                        <div className="issue-header">
                                            <strong>{issue.category || 'Issue'}</strong>
                                            <span className={`priority-badge ${isCritical ? 'critical' : 'warning'}`}>
                                                {issue.severity}
                                            </span>
                                        </div>
                                        <p className="issue-desc">{issue.message}</p>
                                        <div className="issue-loc">📍 {issueFile.filePath}{issueFile.line ? `:${issueFile.line}` : ''}</div>
                                        {typeof issue.risk === 'number' && <div className="issue-loc">Risk: {issue.risk.toFixed(2)}</div>}
                                        {issue.llm_analysis?.summary && <p className="light-text" style={{ marginTop: '0.5rem' }}>{issue.llm_analysis.summary}</p>}
                                        {issue.llm_analysis?.fix && <p className="light-text">Fix: {issue.llm_analysis.fix}</p>}
                                    </div>
                                );
                            })}
                            {selectedIssues.length === 0 && <p className="light-text">No issues selected.</p>}
                        </div>

                    </div>
                </div>

            </main>
        </div>
    );
}

export default StaticAnalysis;
