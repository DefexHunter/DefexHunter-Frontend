import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import ProjectTabs from '../../components/Project/ProjectTabs';
import Sidebar from '../../components/layout/Sidebar';
import { getProject } from '../../services/projectService';
import { ApiRequestError, cancelScaScan, getScaScan, listScaLanguages, startScaScan } from '../../services/scaMlService';
import type { ScaIssue, ScaLanguage, ScaScanResult, ScaStatus } from '../../types';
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

function StaticAnalysis() {
    const { id } = useParams<{ id: string }>();
    const [projectRepo, setProjectRepo] = useState<string>('');
    const [languages, setLanguages] = useState<ScaLanguage[]>([]);
    const [selectedLanguage, setSelectedLanguage] = useState('');
    const [sourceUrl, setSourceUrl] = useState('');
    const [enableLlm, setEnableLlm] = useState(false);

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
        const cache = readScanCache();
        const cached = cache[id];
        if (cached?.scanId) {
            setScanId(cached.scanId);
        }
    }, [id]);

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
                setSourceUrl(`https://github.com/${project.repo_full_name}`);
            } catch (err: unknown) {
                if (!isMounted) return;
                setError(toScaErrorMessage(err, 'Failed to load project details.'));
            }

            try {
                const langs = await listScaLanguages();
                if (!isMounted) return;

                setLanguages(langs.languages);
                if (langs.languages.length > 0) {
                    setSelectedLanguage(langs.languages[0].key);
                }
            } catch (err: unknown) {
                if (!isMounted) return;
                setLanguages([]);
                setSelectedLanguage('');
                setError(toScaErrorMessage(err, 'Failed to load available languages. You can still scan with auto-detect.'));
            }
        };

        void load();
        return () => {
            isMounted = false;
        };
    }, [id]);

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
                const issues = result.issues ?? [];
                setSelectedIssueFile((current) => current ?? issues[0]?.file ?? null);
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
                }
                setError(toScaErrorMessage(err, 'Failed to poll scan status.'));
            }
        };

        void poll();
        return () => {
            active = false;
            if (timer) clearTimeout(timer);
        };
    }, [id, scanId]);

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
            const existing = map.get(issue.file) ?? [];
            existing.push(issue);
            map.set(issue.file, existing);
        });
        return map;
    }, [sortedIssues]);

    const selectedIssues = selectedIssueFile
        ? groupedIssues.get(selectedIssueFile) ?? []
        : [];

    const severityCounts = useMemo(() => {
        if (scanResult?.statistics?.by_severity) {
            return scanResult.statistics.by_severity;
        }

        const counts: Record<string, number> = {};
        sortedIssues.forEach((issue) => {
            const key = issue.severity.toLowerCase();
            counts[key] = (counts[key] ?? 0) + 1;
        });
        return counts;
    }, [sortedIssues, scanResult?.statistics?.by_severity]);

    const handleStartScan = async (): Promise<void> => {
        if (!sourceUrl.trim()) {
            setError('Source URL is required.');
            return;
        }
        setIsStarting(true);
        setError(null);
        try {
            const response = await startScaScan({
                source: sourceUrl.trim(),
                source_type: 'auto',
                language: selectedLanguage || null,
                enable_llm: enableLlm,
                llm_workers: 2,
            });
            setScanId(response.scan_id);
            setScanStatus(response.status);
            setScanResult(null);
            setSelectedIssueFile(null);
            if (id) {
                saveScanIdForProject(id, response.scan_id);
            }
        } catch (err: unknown) {
            setError(toScaErrorMessage(err, 'Failed to start scan.'));
        } finally {
            setIsStarting(false);
        }
    };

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
                        <button className="btn-primary-sm" onClick={() => { void handleStartScan(); }} disabled={isStarting}>
                            {isStarting ? 'Starting...' : 'Run Full Scan'}
                        </button>
                    </div>
                </div>

                <ProjectTabs />

                <div className="content-card" style={{ marginBottom: '1rem' }}>
                    <div className="card-header-flex" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
                        <input
                            className="input"
                            value={sourceUrl}
                            onChange={(e) => setSourceUrl(e.target.value)}
                            placeholder="https://github.com/owner/repo"
                            style={{ minWidth: 280 }}
                        />
                        <select className="input" value={selectedLanguage} onChange={(e) => setSelectedLanguage(e.target.value)}>
                            <option value="">Auto-detect language</option>
                            {languages.map((lang) => (
                                <option key={lang.key} value={lang.key}>{lang.name}</option>
                            ))}
                        </select>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-muted)' }}>
                            <input type="checkbox" checked={enableLlm} onChange={(e) => setEnableLlm(e.target.checked)} />
                            Enable LLM
                        </label>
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
                            <div className="stat-row"><span>High / Critical</span><strong>{(severityCounts.high ?? 0) + (severityCounts.critical ?? 0)}</strong></div>
                            <div className="stat-row"><span>Medium</span><strong>{severityCounts.medium ?? 0}</strong></div>
                            <div className="stat-row"><span>Low</span><strong>{severityCounts.low ?? 0}</strong></div>
                            <div className="stat-row"><span>Categories</span><strong>{Object.keys(scanResult?.statistics?.by_category ?? {}).length}</strong></div>
                            <div className="stat-row" style={{ border: 'none' }}><span>Status</span><strong>{scanStatus ?? 'idle'}</strong></div>
                        </div>

                        <div className="content-card">
                            <div className="card-header-flex" style={{ marginBottom: '1rem' }}>
                                <h3>Detected Issues</h3>
                                <span className="risk-text-bg">{selectedIssues.length} in file</span>
                            </div>
                            {selectedIssues.slice(0, 6).map((issue, idx) => {
                                const level = issue.severity.toLowerCase();
                                const isCritical = level === 'critical' || level === 'high';
                                return (
                                    <div key={`${issue.file}-${idx}`} className={`issue-card ${isCritical ? 'critical' : 'warning'}`}>
                                        <div className="issue-header">
                                            <strong>{issue.category || 'Issue'}</strong>
                                            <span className={`priority-badge ${isCritical ? 'critical' : 'warning'}`}>
                                                {issue.severity}
                                            </span>
                                        </div>
                                        <p className="issue-desc">{issue.message}</p>
                                        <div className="issue-loc">📍 {issue.file}</div>
                                    </div>
                                );
                            })}
                            {selectedIssues.length === 0 && <p className="light-text">No issues selected.</p>}
                        </div>

                        <div className="content-card dark-theme">
                            <h3 style={{ color: 'white', marginBottom: '1rem' }}>Recommendations</h3>
                            {(selectedIssues.length > 0 ? selectedIssues : sortedIssues).slice(0, 4).map((issue, idx) => (
                                <div className="rec-item" key={`rec-${idx}`}>
                                    <div className="rec-num">{idx + 1}</div>
                                    <span>{issue.message}</span>
                                </div>
                            ))}
                            {!sortedIssues.length && <span style={{ color: '#94a3b8' }}>Run a scan to receive recommendations.</span>}
                        </div>
                    </div>
                </div>

            </main>
        </div>
    );
}

export default StaticAnalysis;
