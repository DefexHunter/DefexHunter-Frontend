import { useState, useEffect, useMemo, Fragment, useRef, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { FaFileCode } from 'react-icons/fa';
import { getProjectMetrics, getExtractionStatus } from '../../services/projectService';
import type { FileMetrics, ExtractionStatus } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import './Project.css';
import './AnalysisResult.css';
import './MetricsResults.css';

type SortKey = 'file_path' | 'loc' | 'complexity' | 'essential_cc' | 'halstead_effort' | 'halstead_error' | 'branch_count';
type SortDir = 'asc' | 'desc';

function MetricsResults() {
    const { id } = useParams<{ id: string }>();
    const { getProjectEntry, setProjectEntry } = useProjectFlow();
    const hasLoadedRef = useRef(false);
    const initialCachedEntry = id ? getProjectEntry(id) : null;

    const [metrics, setMetrics] = useState<FileMetrics[]>(() => initialCachedEntry?.metrics ?? []);
    const [status, setStatus] = useState<ExtractionStatus | null>(() => initialCachedEntry?.extractionStatus ?? null);
    const [error, setError] = useState<string | null>(null);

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
            let aVal: number | string = 0;
            let bVal: number | string = 0;
            switch (sortKey) {
                case 'file_path':       aVal = a.file_path; bVal = b.file_path; break;
                case 'loc':             aVal = a.metrics_json?.LOC_TOTAL ?? -1;            bVal = b.metrics_json?.LOC_TOTAL ?? -1; break;
                case 'complexity':      aVal = a.metrics_json?.CYCLOMATIC_COMPLEXITY ?? -1; bVal = b.metrics_json?.CYCLOMATIC_COMPLEXITY ?? -1; break;
                case 'essential_cc':    aVal = a.metrics_json?.ESSENTIAL_COMPLEXITY ?? -1;  bVal = b.metrics_json?.ESSENTIAL_COMPLEXITY ?? -1; break;
                case 'halstead_effort': aVal = a.metrics_json?.HALSTEAD_EFFORT ?? -1;       bVal = b.metrics_json?.HALSTEAD_EFFORT ?? -1; break;
                case 'halstead_error':  aVal = a.metrics_json?.HALSTEAD_ERROR_EST ?? -1;    bVal = b.metrics_json?.HALSTEAD_ERROR_EST ?? -1; break;
                case 'branch_count':    aVal = a.metrics_json?.BRANCH_COUNT ?? -1;          bVal = b.metrics_json?.BRANCH_COUNT ?? -1; break;
            }
            if (aVal < bVal) return sortDir === 'asc' ? -1 : 1;
            if (aVal > bVal) return sortDir === 'asc' ? 1 : -1;
            return 0;
        });
        return result;
    }, [metrics, searchQuery, sortKey, sortDir]);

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
                        <h2 className="breadcrumb-title">Metrics Extraction</h2>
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
                            <div className="metric-card">
                                <div className="metric-icon blue">📄</div>
                                <div className="metric-value">{stats.totalLOC.toLocaleString()}</div>
                                <div className="metric-label">Total Lines of Code</div>
                                <div className="metric-sub">{stats.completedCount} files analyzed</div>
                            </div>
                            <div className="metric-card">
                                <div className="metric-icon blue">⚙️</div>
                                <div className="metric-value">{stats.avgCC.toFixed(1)}</div>
                                <div className="metric-label">Avg Cyclomatic Complexity</div>
                                <div className="metric-sub">Avg Essential CC: {stats.avgEssentialCC.toFixed(1)}</div>
                            </div>
                            <div className="metric-card">
                                <div className="metric-icon blue">🌿</div>
                                <div className="metric-value">{stats.totalBranches.toLocaleString()}</div>
                                <div className="metric-label">Total Branches</div>
                                <div className="metric-sub">Decision points across all files</div>
                            </div>
                            <div className="metric-card">
                                <div className="metric-icon blue">⚡</div>
                                <div className="metric-value">{fmtNum(stats.avgHLEffort, 0)}</div>
                                <div className="metric-label">Avg Halstead Effort</div>
                                <div className="metric-sub">Mental work to understand code</div>
                            </div>
                            <div className="metric-card">
                                <div className="metric-icon blue">🐛</div>
                                <div className="metric-value">{stats.totalErrEst.toFixed(2)}</div>
                                <div className="metric-label">Total Error Estimate</div>
                                <div className="metric-sub">Predicted bugs (Halstead B)</div>
                            </div>
                            <div className="metric-card">
                                <div className="metric-icon blue">💬</div>
                                <div className="metric-value">{stats.commentRatio.toFixed(1)}%</div>
                                <div className="metric-label">Comment Ratio</div>
                                <div className="metric-sub">Comment lines / Total LOC</div>
                            </div>
                        </div>


                        {/* ── File Metrics Table ── */}
                        <div className="content-card">
                            <div className="card-header-flex" style={{ marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
                                <h3>File Metrics ({filteredMetrics.length} / {metrics.length})</h3>
                                <div className="action-group" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
                                    <input
                                        className="metrics-search-input"
                                        placeholder="🔍 Search files…"
                                        value={searchQuery}
                                        onChange={e => setSearchQuery(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="analysis-table-shell metrics-files-shell">
                                <div className="analysis-table-horizontal">
                                    <div className="analysis-table-header-row metrics-files-header-row">
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('file_path')}>
                                                File <span>{sortKey === 'file_path' ? <SortIcon col="file_path" /> : null}</span>
                                            </button>
                                        </span>
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('loc')}>
                                                LOC <span>{sortKey === 'loc' ? <SortIcon col="loc" /> : null}</span>
                                            </button>
                                        </span>
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('complexity')}>
                                                CC <span>{sortKey === 'complexity' ? <SortIcon col="complexity" /> : null}</span>
                                            </button>
                                        </span>
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('essential_cc')}>
                                                Essential CC <span>{sortKey === 'essential_cc' ? <SortIcon col="essential_cc" /> : null}</span>
                                            </button>
                                        </span>
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('branch_count')}>
                                                Branches <span>{sortKey === 'branch_count' ? <SortIcon col="branch_count" /> : null}</span>
                                            </button>
                                        </span>
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('halstead_effort')}>
                                                HL Effort <span>{sortKey === 'halstead_effort' ? <SortIcon col="halstead_effort" /> : null}</span>
                                            </button>
                                        </span>
                                        <span>
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('halstead_error')}>
                                                Error Est. <span>{sortKey === 'halstead_error' ? <SortIcon col="halstead_error" /> : null}</span>
                                            </button>
                                        </span>
                                        <span>Action</span>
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
                )}
        </>
    );
}

export default MetricsResults;
