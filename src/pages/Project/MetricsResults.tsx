import { useState, useEffect, useMemo, Fragment, useRef, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { FaFileCode, FaProjectDiagram, FaCodeBranch, FaBolt, FaBug, FaCommentAlt, FaFileExcel } from 'react-icons/fa';
import * as XLSX from 'xlsx';
import { getProjectMetrics, getExtractionStatus, getProject } from '../../services/projectService';
import type { FileMetrics, ExtractionStatus, JM1Metrics, ApiProject } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import './Project.css';
import './AnalysisResult.css';
import './MetricsResults.css';

type SortKey = 'file_path' | 'status' | keyof JM1Metrics;
type SortDir = 'asc' | 'desc';

const metricSortKeys = new Set<SortKey>([
    'LOC_BLANK',
    'BRANCH_COUNT',
    'LOC_CODE_AND_COMMENT',
    'LOC_COMMENTS',
    'CYCLOMATIC_COMPLEXITY',
    'DESIGN_COMPLEXITY',
    'ESSENTIAL_COMPLEXITY',
    'LOC_EXECUTABLE',
    'HALSTEAD_CONTENT',
    'HALSTEAD_DIFFICULTY',
    'HALSTEAD_EFFORT',
    'HALSTEAD_ERROR_EST',
    'HALSTEAD_LENGTH',
    'HALSTEAD_LEVEL',
    'HALSTEAD_PROG_TIME',
    'HALSTEAD_VOLUME',
    'NUM_OPERANDS',
    'NUM_OPERATORS',
    'NUM_UNIQUE_OPERANDS',
    'NUM_UNIQUE_OPERATORS',
    'LOC_TOTAL',
]);

function MetricsResults() {
    const { id } = useParams<{ id: string }>();
    const { getProjectEntry, setProjectEntry } = useProjectFlow();
    const hasLoadedRef = useRef(false);
    const initialCachedEntry = id ? getProjectEntry(id) : null;

    const [metrics, setMetrics] = useState<FileMetrics[]>(() => initialCachedEntry?.metrics ?? []);
    const [status, setStatus] = useState<ExtractionStatus | null>(() => initialCachedEntry?.extractionStatus ?? null);
    const [projectName, setProjectName] = useState<string>('');
    const [error, setError] = useState<string | null>(null);
    const [downloadToast, setDownloadToast] = useState<'idle' | 'preparing' | 'done'>('idle');
    const toastTimerRef = useRef<number | null>(null);

    const [searchQuery, setSearchQuery] = useState('');
    const [sortKey, setSortKey] = useState<SortKey>('file_path');
    const [sortDir, setSortDir] = useState<SortDir>('asc');
    const [expandedRow, setExpandedRow] = useState<string | null>(null);
    const [closingRow, setClosingRow] = useState<string | null>(null);
    const collapseTimerRef = useRef<number | null>(null);

    const isExtractionComplete = status
        ? (status.total > 0 && status.completed + status.failed >= status.total)
        : false;

    const refreshMetrics = useCallback(async (showLoader: boolean): Promise<void> => {
        if (!id) return;
        if (showLoader) {
            setError(null);
        }
        try {
            const statusData = await getExtractionStatus(id).catch(() => null);
            let metricsData: FileMetrics[] | null = null;
            let metricsError: unknown = null;

            try {
                metricsData = await getProjectMetrics(id);
            } catch (err: unknown) {
                metricsError = err;
            }

            setStatus(statusData);
            if (metricsData) {
                setMetrics(metricsData);
            }
            setProjectEntry(id, {
                ...(metricsData ? { metrics: metricsData } : {}),
                extractionStatus: statusData,
            });

            const extractionDone = statusData
                ? statusData.total > 0 && statusData.completed + statusData.failed >= statusData.total
                : false;
            if (metricsError && showLoader && extractionDone) {
                setError(metricsError instanceof Error ? metricsError.message : 'Failed to load metrics.');
            }
        } catch (err: unknown) {
            if (showLoader) {
                setError(err instanceof Error ? err.message : 'Failed to load metrics.');
            }
        } finally {
            hasLoadedRef.current = true;
        }
    }, [id, setProjectEntry]);

    useEffect(() => {
        if (!id) return;
        getProject(id).then((p: ApiProject) => setProjectName(p.name)).catch(() => {});
    }, [id]);

    useEffect(() => {
        if (!id) return;
        const cachedEntry = getProjectEntry(id);
        const hasCachedMetrics = (cachedEntry?.metrics?.length ?? 0) > 0;
        const shouldRefreshMetrics = !hasCachedMetrics
            || (cachedEntry?.extractionStatus
                ? (cachedEntry.extractionStatus.total > 0
                    && (cachedEntry.extractionStatus.pending > 0
                        || cachedEntry.extractionStatus.completed + cachedEntry.extractionStatus.failed < cachedEntry.extractionStatus.total))
                : true);

        if (cachedEntry?.metrics) {
            setMetrics(cachedEntry.metrics);
            if (cachedEntry.extractionStatus) {
                setStatus(cachedEntry.extractionStatus);
            }
            hasLoadedRef.current = true;
            if (shouldRefreshMetrics) {
                void refreshMetrics(false);
            }
            return;
        }

        void refreshMetrics(!hasLoadedRef.current);
    }, [getProjectEntry, id, refreshMetrics]);

    useEffect(() => {
        if (!id) return;
        const isComplete = status
            ? status.total > 0 && status.completed + status.failed >= status.total
            : false;
        if (isComplete && (metrics.length > 0 || (status?.completed ?? 0) === 0)) return;
        const shouldPoll = status == null || !isComplete || metrics.length === 0;
        if (!shouldPoll) return;
        const intervalId = setInterval(() => {
            void refreshMetrics(false);
        }, 5000);
        return () => clearInterval(intervalId);
    }, [id, status, metrics.length, refreshMetrics]);

    const stats = useMemo(() => {
        const completed = metrics.filter(m => m.status === 'COMPLETED' && m.metrics_json);
        const n = completed.length;
        const totalLOC        = completed.reduce((s, m) => s + (m.metrics_json?.LOC_TOTAL ?? 0), 0);
        const totalComments   = completed.reduce((s, m) => s + (m.metrics_json?.LOC_COMMENTS ?? 0), 0);
        const totalBranches   = completed.reduce((s, m) => s + (m.metrics_json?.BRANCH_COUNT ?? 0), 0);
        const totalErrEst     = completed.reduce((s, m) => s + (m.metrics_json?.HALSTEAD_ERROR_EST ?? 0), 0);
        const avgCC           = n > 0 ? completed.reduce((s, m) => s + (m.metrics_json?.CYCLOMATIC_COMPLEXITY ?? 0), 0) / n : 0;
        const avgEssentialCC  = n > 0 ? completed.reduce((s, m) => s + (m.metrics_json?.ESSENTIAL_COMPLEXITY ?? 0), 0) / n : 0;
        const avgHLEffort     = n > 0 ? completed.reduce((s, m) => s + (m.metrics_json?.HALSTEAD_EFFORT ?? 0), 0) / n : 0;
        const commentRatio    = totalLOC > 0 ? (totalComments / totalLOC) * 100 : 0;
        const failedCount     = metrics.filter(m => m.status === 'FAILED').length;
        const pendingCount    = metrics.filter(m => m.status === 'PENDING').length;
        return { totalLOC, totalBranches, totalErrEst, avgCC, avgEssentialCC, avgHLEffort, commentRatio, completedCount: n, failedCount, pendingCount };
    }, [metrics]);

    const filteredMetrics = useMemo(() => {
        const normalizedQuery = searchQuery.trim().toLowerCase();
        let result = metrics.filter(m => {
            if (!normalizedQuery) return true;
            const fileMatch = m.file_path.toLowerCase().includes(normalizedQuery);
            const fnMatch = m.function_metrics?.some(fn =>
                fn.function_name.toLowerCase().includes(normalizedQuery)
            );
            return fileMatch || Boolean(fnMatch);
        });
        result = [...result].sort((a, b) => {
            const aVal = getSortValue(a, sortKey);
            const bVal = getSortValue(b, sortKey);

            if (aVal == null && bVal == null) return a.file_path.localeCompare(b.file_path);
            if (aVal == null) return 1;
            if (bVal == null) return -1;

            const comparison = typeof aVal === 'string' && typeof bVal === 'string'
                ? aVal.localeCompare(bVal, undefined, { sensitivity: 'base', numeric: true })
                : Number(aVal) - Number(bVal);

            if (comparison === 0) return a.file_path.localeCompare(b.file_path);
            return sortDir === 'asc' ? comparison : -comparison;
        });
        return result;
    }, [metrics, searchQuery, sortKey, sortDir]);

    function getSortValue(metric: FileMetrics, key: SortKey): number | string | null {
        if (key === 'file_path') return metric.file_path;
        if (key === 'status') return metric.status;
        if (metricSortKeys.has(key)) return metric.metrics_json?.[key] ?? null;
        return null;
    }

    function handleSort(key: SortKey) {
        if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
        else { setSortKey(key); setSortDir('asc'); }
    }

    function SortIcon({ col }: { col: SortKey }) {
        if (sortKey !== col) return <span className="sort-icon neutral">↕</span>;
        return <span className="sort-icon active">{sortDir === 'asc' ? '↑' : '↓'}</span>;
    }

    const startCollapse = (rowId: string) => {
        setClosingRow(rowId);
        if (collapseTimerRef.current != null) {
            window.clearTimeout(collapseTimerRef.current);
        }
        collapseTimerRef.current = window.setTimeout(() => {
            setClosingRow(current => (current === rowId ? null : current));
            collapseTimerRef.current = null;
        }, 430);
    };

    const handleToggleRow = (rowId: string) => {
        if (expandedRow === rowId) {
            setExpandedRow(null);
            startCollapse(rowId);
            return;
        }
        if (expandedRow) {
            startCollapse(expandedRow);
        }
        setClosingRow(current => (current === rowId ? null : current));
        setExpandedRow(rowId);
    };



    function exportToExcel() {
        if (toastTimerRef.current != null) window.clearTimeout(toastTimerRef.current);
        setDownloadToast('preparing');

        // Defer heavy XLSX work to next tick so the 'preparing' state renders first
        window.setTimeout(() => {
            const rows = metrics.map((m) => ({
                // ── Identity ──
                'File Path':                  m.file_path,
                'Commit SHA':                 m.commit_sha,
                'Status':                     m.status,
                'Error Message':              m.error_message ?? '',
                'Extracted At':               m.created_at,
                // ── Lines of Code ──
                'LOC Total':                  m.metrics_json?.LOC_TOTAL ?? '',
                'LOC Executable':             m.metrics_json?.LOC_EXECUTABLE ?? '',
                'LOC Comments':               m.metrics_json?.LOC_COMMENTS ?? '',
                'LOC Blank':                  m.metrics_json?.LOC_BLANK ?? '',
                'LOC Code & Comment':         m.metrics_json?.LOC_CODE_AND_COMMENT ?? '',
                // ── Complexity ──
                'Cyclomatic Complexity':      m.metrics_json?.CYCLOMATIC_COMPLEXITY ?? '',
                'Essential Complexity':       m.metrics_json?.ESSENTIAL_COMPLEXITY ?? '',
                'Design Complexity':          m.metrics_json?.DESIGN_COMPLEXITY ?? '',
                'Branch Count':               m.metrics_json?.BRANCH_COUNT ?? '',
                // ── Operators & Operands ──
                'Num Operators (N1)':         m.metrics_json?.NUM_OPERATORS ?? '',
                'Num Unique Operators (n1)':  m.metrics_json?.NUM_UNIQUE_OPERATORS ?? '',
                'Num Operands (N2)':          m.metrics_json?.NUM_OPERANDS ?? '',
                'Num Unique Operands (n2)':   m.metrics_json?.NUM_UNIQUE_OPERANDS ?? '',
                // ── Halstead ──
                'Halstead Volume':            m.metrics_json?.HALSTEAD_VOLUME ?? '',
                'Halstead Difficulty':        m.metrics_json?.HALSTEAD_DIFFICULTY ?? '',
                'Halstead Effort':            m.metrics_json?.HALSTEAD_EFFORT ?? '',
                'Halstead Error Est. (B)':    m.metrics_json?.HALSTEAD_ERROR_EST ?? '',
                'Halstead Length (N)':        m.metrics_json?.HALSTEAD_LENGTH ?? '',
                'Halstead Level':             m.metrics_json?.HALSTEAD_LEVEL ?? '',
                'Halstead Prog Time (s)':     m.metrics_json?.HALSTEAD_PROG_TIME ?? '',
                'Halstead Content':           m.metrics_json?.HALSTEAD_CONTENT ?? '',
            }));

            const ws = XLSX.utils.json_to_sheet(rows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, 'File Metrics');
            const colWidths = Object.keys(rows[0] ?? {}).map((key) => ({
                wch: Math.max(key.length, ...rows.map((r) => String(r[key as keyof typeof r] ?? '').length)) + 2,
            }));
            ws['!cols'] = colWidths;

            const safeName = (projectName || id || 'project').replace(/[\\/:*?"<>|]/g, '_');
            XLSX.writeFile(wb, `${safeName} - Metrics.xlsx`);

            setDownloadToast('done');
            toastTimerRef.current = window.setTimeout(() => setDownloadToast('idle'), 4000);
        }, 60);
    }

    if (error) {
        return (
            <div className="content-card metrics-centered" style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⚠️</div>
                <p style={{ color: '#ef4444', marginBottom: '1rem' }}>{error}</p>
            </div>
        );
    }

    const fmtNum = (v: number | undefined | null, decimals = 1) =>
        v != null ? v.toLocaleString(undefined, { maximumFractionDigits: decimals }) : '—';


    return (
        <>
                <div className="card-header-flex" style={{ marginBottom: '1rem' }}>
                    <div>
                        <h2 className="breadcrumb-title metrics-results-title">Metrics Extraction</h2>
                        <p className="breadcrumb-repo">Code quality and complexity metrics extracted from repository files</p>
                    </div>
                </div>

                {/* ── Extraction Status Banner ── */}
                {status && status.total > 0 && !isExtractionComplete && (
                    <div className="content-card extraction-banner" style={{
                        borderLeft: `4px solid var(--primary, #6366f1)`,
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <strong>
                                    {`⏳ Extracting… ${status.completed + status.failed} / ${status.total} files`}
                                </strong>
                                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                                    Completed: {status.completed} &nbsp;|&nbsp; Failed: {status.failed} &nbsp;|&nbsp; Pending: {status.pending}
                                </p>
                            </div>
                            <div style={{ minWidth: 140 }}>
                                <div style={{ background: 'var(--border)', borderRadius: 999, height: 8, overflow: 'hidden' }}>
                                    <div style={{
                                        width: `${Math.round(((status.completed + status.failed) / status.total) * 100)}%`,
                                        height: '100%', background: 'var(--primary, #6366f1)', transition: 'width 0.5s',
                                    }} />
                                </div>
                                <p style={{ fontSize: '0.75rem', textAlign: 'right', marginTop: '0.2rem', color: 'var(--text-muted)' }}>
                                    {Math.round(((status.completed + status.failed) / status.total) * 100)}%
                                </p>
                            </div>
                        </div>
                    </div>
                )}

                {metrics.length === 0 && (
                    <div className="content-card" style={{ textAlign: 'center', padding: '3rem' }}>
                        <div className="gear-loading" style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>⚙️</div>
                        <h3>Extracting metrics…</h3>
                        <p className="light-text" style={{ marginBottom: '1.5rem' }}>
                            This can take a few minutes for large repositories.
                        </p>
                    </div>
                )}

                {metrics.length > 0 && (
                    <>
                        {/* ── Summary Cards ── */}
                        <div className="metrics-grid metrics-grid-6">
                            <div className="metric-card mcard-indigo">
                                <div className="mcard-icon-row">
                                    <div className="mcard-icon"><FaFileCode /></div>
                                    <span className="mcard-tag">LOC</span>
                                </div>
                                <div className="metric-value">{stats.totalLOC.toLocaleString()}</div>
                                <div className="metric-label">Total Lines of Code</div>
                                <div className="mcard-bar" />
                            </div>
                            <div className="metric-card mcard-violet">
                                <div className="mcard-icon-row">
                                    <div className="mcard-icon"><FaProjectDiagram /></div>
                                    <span className="mcard-tag">CC</span>
                                </div>
                                <div className="metric-value">{stats.avgCC.toFixed(1)}</div>
                                <div className="metric-label">Avg Cyclomatic Complexity</div>
                                <div className="mcard-bar" />
                            </div>
                            <div className="metric-card mcard-emerald">
                                <div className="mcard-icon-row">
                                    <div className="mcard-icon"><FaCodeBranch /></div>
                                    <span className="mcard-tag">Branches</span>
                                </div>
                                <div className="metric-value">{stats.totalBranches.toLocaleString()}</div>
                                <div className="metric-label">Total Branches</div>
                                <div className="mcard-bar" />
                            </div>
                            <div className="metric-card mcard-amber">
                                <div className="mcard-icon-row">
                                    <div className="mcard-icon"><FaBolt /></div>
                                    <span className="mcard-tag">Halstead</span>
                                </div>
                                <div className="metric-value">{fmtNum(stats.avgHLEffort, 0)}</div>
                                <div className="metric-label">Avg Halstead Effort</div>
                                <div className="mcard-bar" />
                            </div>
                            <div className="metric-card mcard-rose">
                                <div className="mcard-icon-row">
                                    <div className="mcard-icon"><FaBug /></div>
                                    <span className="mcard-tag">Errors</span>
                                </div>
                                <div className="metric-value">{stats.totalErrEst.toFixed(2)}</div>
                                <div className="metric-label">Total Error Estimate</div>
                                <div className="mcard-bar" />
                            </div>
                            <div className="metric-card mcard-sky">
                                <div className="mcard-icon-row">
                                    <div className="mcard-icon"><FaCommentAlt /></div>
                                    <span className="mcard-tag">Docs</span>
                                </div>
                                <div className="metric-value">{stats.commentRatio.toFixed(1)}%</div>
                                <div className="metric-label">Comment Ratio</div>
                                <div className="mcard-bar" />
                            </div>
                        </div>


                        {/* ── File Metrics Table ── */}
                        <div className="content-card">
                            <div className="card-header-flex metrics-table-toolbar">
                                <h3>File Metrics ({filteredMetrics.length} / {metrics.length})</h3>
                                <div className="metrics-table-tools">
                                    <input
                                        className="metrics-search-input"
                                        placeholder="🔍 Search files…"
                                        value={searchQuery}
                                        onChange={e => setSearchQuery(e.target.value)}
                                    />
                                    <button
                                        className="btn-outline-sm metrics-export-btn"
                                        onClick={exportToExcel}
                                        disabled={metrics.length === 0}
                                        title="Export all metrics to Excel"
                                    >
                                        <FaFileExcel aria-hidden="true" />
                                        <span>Export to Excel</span>
                                    </button>
                                </div>
                            </div>

                            <div className="analysis-table-shell metrics-files-shell">
                                <div className="analysis-table-horizontal">
                                    <div className="analysis-table-header-row metrics-files-header-row">
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('file_path')}>
                                                File <span><SortIcon col="file_path" /></span>
                                            </button>
                                        </span>
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('LOC_TOTAL')}>
                                                LOC <span><SortIcon col="LOC_TOTAL" /></span>
                                            </button>
                                        </span>
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('CYCLOMATIC_COMPLEXITY')}>
                                                CC <span><SortIcon col="CYCLOMATIC_COMPLEXITY" /></span>
                                            </button>
                                        </span>
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('ESSENTIAL_COMPLEXITY')}>
                                                Essential CC <span><SortIcon col="ESSENTIAL_COMPLEXITY" /></span>
                                            </button>
                                        </span>
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('BRANCH_COUNT')}>
                                                Branches <span><SortIcon col="BRANCH_COUNT" /></span>
                                            </button>
                                        </span>
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('HALSTEAD_EFFORT')}>
                                                HL Effort <span><SortIcon col="HALSTEAD_EFFORT" /></span>
                                            </button>
                                        </span>
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('HALSTEAD_ERROR_EST')}>
                                                Error Est. <span><SortIcon col="HALSTEAD_ERROR_EST" /></span>
                                            </button>
                                        </span>
                                        <span aria-label="Row actions"></span>
                                    </div>
                                    <div className="analysis-table-body-scroll metrics-files-body-scroll">
                                        <table className="analysis-table metrics-analysis-table">
                                            <colgroup>
                                                <col className="metrics-col-file" />
                                                <col className="metrics-col-number" />
                                                <col className="metrics-col-number" />
                                                <col className="metrics-col-number-wide" />
                                                <col className="metrics-col-number" />
                                                <col className="metrics-col-number-wide" />
                                                <col className="metrics-col-number-wide" />
                                                <col className="metrics-col-action" />
                                            </colgroup>
                                            <tbody>
                                        {filteredMetrics.length === 0 && (
                                            <tr>
                                                <td colSpan={8} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                                                    No files match your filter.
                                                </td>
                                            </tr>
                                        )}
                                        {filteredMetrics.map((m) => {
                                            const isExpanded = expandedRow === m.id;
                                            const isClosing = closingRow === m.id;
                                            const fileName = m.file_path.split('/').pop() ?? m.file_path;
                                            const dirPath  = m.file_path.includes('/')
                                                ? m.file_path.substring(0, m.file_path.lastIndexOf('/'))
                                                : '';
                                            return (
                                                <Fragment key={m.id}>
                                                    <tr className={`analysis-asset-row metrics-row${isExpanded ? ' expanded' : ''}`}>
                                                        <td data-label="File">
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
                                                        <td data-label="LOC" className="num-cell">{fmtNum(m.metrics_json?.LOC_TOTAL, 0)}</td>
                                                        <td data-label="CC" className="num-cell">{fmtNum(m.metrics_json?.CYCLOMATIC_COMPLEXITY)}</td>
                                                        <td data-label="Essential CC" className="num-cell">{fmtNum(m.metrics_json?.ESSENTIAL_COMPLEXITY)}</td>
                                                        <td data-label="Branches" className="num-cell">{fmtNum(m.metrics_json?.BRANCH_COUNT, 0)}</td>
                                                        <td data-label="HL Effort" className="num-cell">{fmtNum(m.metrics_json?.HALSTEAD_EFFORT, 0)}</td>
                                                        <td data-label="Error Est." className="num-cell">{fmtNum(m.metrics_json?.HALSTEAD_ERROR_EST, 4)}</td>
                                                        <td data-label="Action">
                                                            {m.status === 'COMPLETED' && (
                                                                <button
                                                                    className={`btn-outline-sm expand-btn ${isExpanded ? 'expanded' : 'collapsed'}`}
                                                                    onClick={() => handleToggleRow(m.id)}
                                                                >
                                                                    <span>{isExpanded ? 'Less' : 'More'}</span>
                                                                </button>
                                                            )}
                                                            {m.status === 'FAILED' && m.error_message && (
                                                                <button
                                                                    className={`btn-outline-sm expand-btn ${isExpanded ? 'expanded' : 'collapsed'}`}
                                                                    onClick={() => handleToggleRow(m.id)}
                                                                >
                                                                    <span>{isExpanded ? 'Hide Error' : 'Error'}</span>
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>

                                                    {(isExpanded || isClosing) && m.status === 'COMPLETED' && m.metrics_json && (
                                                        <tr key={`${m.id}-detail`} className="metrics-detail-row">
                                                            <td colSpan={8}>
                                                                <div className={`metrics-detail-panel ${isExpanded ? 'expanded' : 'collapsing'}`}>
                                                                    <div className="metrics-detail-panel-inner">
                                                                        <div className="metrics-detail-grid">
                                                                            <div className="metrics-detail-section">
                                                                                <h4>Lines of Code</h4>
                                                                                <div className="detail-kv-grid">
                                                                                    <span>Total</span>          <span>{m.metrics_json.LOC_TOTAL}</span>
                                                                                    <span>Executable</span>     <span>{m.metrics_json.LOC_EXECUTABLE}</span>
                                                                                    <span>Comments</span>       <span>{m.metrics_json.LOC_COMMENTS}</span>
                                                                                    <span>Blank</span>           <span>{m.metrics_json.LOC_BLANK}</span>
                                                                                </div>
                                                                            </div>
                                                                            <div className="metrics-detail-section">
                                                                                <h4>Complexity</h4>
                                                                                <div className="detail-kv-grid">
                                                                                    <span>Cyclomatic (CC)</span>  <span>{fmtNum(m.metrics_json.CYCLOMATIC_COMPLEXITY, 2)}</span>
                                                                                    <span>Essential CC</span>     <span>{fmtNum(m.metrics_json.ESSENTIAL_COMPLEXITY, 2)}</span>
                                                                                    <span>Design CC</span>        <span>{fmtNum(m.metrics_json.DESIGN_COMPLEXITY, 2)}</span>
                                                                                    <span>Branch Count</span>     <span>{m.metrics_json.BRANCH_COUNT}</span>
                                                                                </div>
                                                                            </div>
                                                                            <div className="metrics-detail-section">
                                                                                <h4>Operators &amp; Operands</h4>
                                                                                <div className="detail-kv-grid">
                                                                                    <span>Operators (N1)</span>      <span>{m.metrics_json.NUM_OPERATORS}</span>
                                                                                    <span>Unique Ops (n1)</span>     <span>{m.metrics_json.NUM_UNIQUE_OPERATORS}</span>
                                                                                    <span>Operands (N2)</span>       <span>{m.metrics_json.NUM_OPERANDS}</span>
                                                                                    <span>Unique Opnds (n2)</span>   <span>{m.metrics_json.NUM_UNIQUE_OPERANDS}</span>
                                                                                </div>
                                                                            </div>
                                                                            <div className="metrics-detail-section halstead-section">
                                                                                <h4>Halstead Metrics</h4>
                                                                                <div className="detail-kv-grid">
                                                                                    <span>Volume</span>        <span>{fmtNum(m.metrics_json.HALSTEAD_VOLUME, 2)}</span>
                                                                                    <span>Difficulty</span>    <span>{fmtNum(m.metrics_json.HALSTEAD_DIFFICULTY, 2)}</span>
                                                                                    <span>Effort</span>        <span>{fmtNum(m.metrics_json.HALSTEAD_EFFORT, 2)}</span>
                                                                                    <span>Error Est. (B)</span><span>{fmtNum(m.metrics_json.HALSTEAD_ERROR_EST, 4)}</span>
                                                                                    <span>Prog Time (s)</span> <span>{fmtNum(m.metrics_json.HALSTEAD_PROG_TIME, 2)}</span>
                                                                                    <span>Level</span>         <span>{fmtNum(m.metrics_json.HALSTEAD_LEVEL, 4)}</span>
                                                                                    <span>Length (N)</span>    <span>{m.metrics_json.HALSTEAD_LENGTH}</span>
                                                                                    <span>Content</span>       <span>{fmtNum(m.metrics_json.HALSTEAD_CONTENT, 2)}</span>
                                                                                </div>
                                                                            </div>
                                                                        </div>

                                                                        {m.function_metrics && m.function_metrics.length > 0 && (
                                                                            <div className="function-metrics-section">
                                                                                <h4>Function-Level Metrics ({m.function_metrics.length} functions)</h4>
                                                                                <div className="function-metrics-table-wrap">
                                                                                    <table className="projects-table" style={{ fontSize: '0.82rem' }}>
                                                                                        <thead>
                                                                                            <tr>
                                                                                                <th>Function</th>
                                                                                                <th>Lines</th>
                                                                                                <th>LOC</th>
                                                                                                <th>CC</th>
                                                                                                <th>Essential CC</th>
                                                                                                <th>Design CC</th>
                                                                                                <th>Branches</th>
                                                                                                <th>HL Effort</th>
                                                                                                <th>Error Est.</th>
                                                                                            </tr>
                                                                                        </thead>
                                                                                        <tbody>
                                                                                            {m.function_metrics.map((fn) => (
                                                                                                <tr key={`${fn.function_name}-${fn.start_line}-${fn.end_line}`}>
                                                                                                    <td><code style={{ fontSize: '0.8rem' }}>{fn.function_name}</code></td>
                                                                                                    <td className="num-cell">{fn.start_line}–{fn.end_line}</td>
                                                                                                    <td className="num-cell">{fmtNum(fn.LOC_TOTAL, 0)}</td>
                                                                                                    <td className="num-cell">{fmtNum(fn.CYCLOMATIC_COMPLEXITY)}</td>
                                                                                                    <td className="num-cell">{fmtNum(fn.ESSENTIAL_COMPLEXITY)}</td>
                                                                                                    <td className="num-cell">{fmtNum(fn.DESIGN_COMPLEXITY)}</td>
                                                                                                    <td className="num-cell">{fmtNum(fn.BRANCH_COUNT, 0)}</td>
                                                                                                    <td className="num-cell">{fmtNum(fn.HALSTEAD_EFFORT, 0)}</td>
                                                                                                    <td className="num-cell">{fmtNum(fn.HALSTEAD_ERROR_EST, 4)}</td>
                                                                                                </tr>
                                                                                            ))}
                                                                                        </tbody>
                                                                                    </table>
                                                                                </div>
                                                                            </div>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    )}

                                                    {(isExpanded || isClosing) && m.status === 'FAILED' && (
                                                        <tr key={`${m.id}-err`} className="metrics-detail-row">
                                                            <td colSpan={8}>
                                                                <div className={`metrics-detail-panel ${isExpanded ? 'expanded' : 'collapsing'}`}>
                                                                    <div className="metrics-detail-panel-inner">
                                                                        <div style={{ padding: '1rem', background: 'rgba(239,68,68,0.07)', borderRadius: 8, color: '#ef4444' }}>
                                                                            <strong>Error:</strong> {m.error_message ?? 'Unknown error'}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    )}
                                                </Fragment>
                                            );
                                        })}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </>
                )}\n
                {/* ── Download Toast ── */}
                {downloadToast !== 'idle' && (
                    <div className={`download-toast ${downloadToast === 'done' ? 'toast-done' : 'toast-preparing'}`}>
                        <div className="download-toast-icon">
                            {downloadToast === 'preparing' ? (
                                <div className="toast-spinner" />
                            ) : (
                                <FaFileExcel />
                            )}
                        </div>
                        <div className="download-toast-body">
                            <span className="download-toast-title">
                                {downloadToast === 'preparing' ? 'Preparing file…' : 'Download complete'}
                            </span>
                            <span className="download-toast-sub">
                                {(projectName || 'Project')} - Metrics.xlsx
                            </span>
                        </div>
                        {downloadToast === 'done' && (
                            <button
                                className="download-toast-close"
                                onClick={() => setDownloadToast('idle')}
                                aria-label="Dismiss"
                            >✕</button>
                        )}
                    </div>
                )}
        </>
    );
}

export default MetricsResults;
