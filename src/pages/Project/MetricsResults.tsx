import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import ProjectTabs from '../../components/Project/ProjectTabs';
import { getProjectMetrics, getExtractionStatus, getProject } from '../../services/projectService';
import type { FileMetrics, ExtractionStatus, ApiProject } from '../../types';
import './Project.css';
import './MetricsResults.css';

type SortKey = 'file_path' | 'loc' | 'complexity' | 'essential_cc' | 'halstead_effort' | 'halstead_error' | 'branch_count' | 'status';
type SortDir = 'asc' | 'desc';
type StatusFilter = 'all' | 'completed' | 'failed' | 'pending';

function MetricsResults() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();

    const [project, setProject] = useState<ApiProject | null>(null);
    const [metrics, setMetrics] = useState<FileMetrics[]>([]);
    const [status, setStatus] = useState<ExtractionStatus | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
    const [sortKey, setSortKey] = useState<SortKey>('file_path');
    const [sortDir, setSortDir] = useState<SortDir>('asc');
    const [expandedRow, setExpandedRow] = useState<string | null>(null);

    useEffect(() => {
        if (!id) return;
        void (async () => {
            setIsLoading(true);
            setError(null);
            try {
                const [proj, metricsData, statusData] = await Promise.all([
                    getProject(id),
                    getProjectMetrics(id),
                    getExtractionStatus(id).catch(() => null),
                ]);
                setProject(proj);
                setMetrics(metricsData);
                setStatus(statusData);
            } catch (err: unknown) {
                setError(err instanceof Error ? err.message : 'Failed to load metrics.');
            } finally {
                setIsLoading(false);
            }
        })();
    }, [id]);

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
        let result = metrics.filter(m => {
            if (!m.file_path.toLowerCase().includes(searchQuery.toLowerCase())) return false;
            if (statusFilter === 'all') return true;
            return m.status === statusFilter.toUpperCase();
        });
        result = [...result].sort((a, b) => {
            let aVal: number | string = 0;
            let bVal: number | string = 0;
            switch (sortKey) {
                case 'file_path':       aVal = a.file_path; bVal = b.file_path; break;
                case 'status':          aVal = a.status; bVal = b.status; break;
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
    }, [metrics, searchQuery, statusFilter, sortKey, sortDir]);

    function handleSort(key: SortKey) {
        if (sortKey === key) setSortDir(d => d === 'asc' ? 'desc' : 'asc');
        else { setSortKey(key); setSortDir('asc'); }
    }

    function SortIcon({ col }: { col: SortKey }) {
        if (sortKey !== col) return <span className="sort-icon neutral">↕</span>;
        return <span className="sort-icon active">{sortDir === 'asc' ? '↑' : '↓'}</span>;
    }

    if (isLoading) {
        return (
            <div className="dashboard-container">
                <Sidebar />
                <main className="dashboard-main metrics-centered">
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⏳</div>
                        Loading metrics…
                    </div>
                </main>
            </div>
        );
    }

    if (error) {
        return (
            <div className="dashboard-container">
                <Sidebar />
                <main className="dashboard-main metrics-centered">
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⚠️</div>
                        <p style={{ color: '#ef4444', marginBottom: '1rem' }}>{error}</p>
                        <button className="btn-outline-sm" onClick={() => { void navigate(`/project/${id}`); }}>Back to Project</button>
                    </div>
                </main>
            </div>
        );
    }

    const isExtractionComplete = status
        ? (status.total > 0 && status.completed + status.failed >= status.total)
        : false;

    const fmtNum = (v: number | undefined | null, decimals = 1) =>
        v != null ? v.toLocaleString(undefined, { maximumFractionDigits: decimals }) : '—';

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">

                {/* ── Header ── */}
                <div className="project-breadcrumb-row">
                    <div className="breadcrumb-box">
                        <div className="repo-icon" />
                        <div>
                            <h2 className="breadcrumb-title">Metrics Results</h2>
                            <p className="breadcrumb-repo">
                                {project
                                    ? <a href={`https://github.com/${project.repo_full_name}`} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>{project.repo_full_name}</a>
                                    : '—'}
                                {project && <> &bull; Branch: <strong>{project.branch}</strong></>}
                            </p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button className="btn-outline-sm" onClick={() => { void navigate(`/project/${id}`); }}>← Project Overview</button>
                    </div>
                </div>

                {/* ── Tabs ── */}
                <ProjectTabs />

                {/* ── Extraction Status Banner ── */}
                {status && (
                    <div className="content-card extraction-banner" style={{
                        borderLeft: `4px solid ${isExtractionComplete ? (status.failed > 0 ? '#f59e0b' : '#10b981') : 'var(--primary, #6366f1)'}`,
                    }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <div>
                                <strong>
                                    {status.total === 0
                                        ? '⏳ Extraction queued…'
                                        : isExtractionComplete
                                            ? status.failed > 0
                                                ? `⚠️ Extraction complete — ${status.failed} file(s) failed`
                                                : `✅ Extraction complete — ${status.completed} files analyzed`
                                            : `⏳ Extracting… ${status.completed + status.failed} / ${status.total} files`}
                                </strong>
                                {status.total > 0 && (
                                    <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                                        Completed: {status.completed} &nbsp;|&nbsp; Failed: {status.failed} &nbsp;|&nbsp; Pending: {status.pending}
                                    </p>
                                )}
                            </div>
                            {!isExtractionComplete && status.total > 0 && (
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
                            )}
                        </div>
                    </div>
                )}

                {/* ── Empty state ── */}
                {metrics.length === 0 && (
                    <div className="content-card" style={{ textAlign: 'center', padding: '3rem' }}>
                        <div style={{ fontSize: '2.5rem', marginBottom: '1rem' }}>📊</div>
                        <h3>No metrics yet</h3>
                        <p className="light-text" style={{ marginBottom: '1.5rem' }}>
                            Run extraction from the Project Overview page to generate metrics.
                        </p>
                        <button className="btn-primary-sm" onClick={() => { void navigate(`/project/${id}`); }}>▶ Go to Project</button>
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
                                    {(['all', 'completed', 'failed', 'pending'] as StatusFilter[]).map(f => (
                                        <button
                                            key={f}
                                            className={`btn-outline-sm${statusFilter === f ? ' active-filter' : ''}`}
                                            onClick={() => setStatusFilter(f)}
                                        >
                                            {f.charAt(0).toUpperCase() + f.slice(1)}
                                            {f === 'all'       && ` (${metrics.length})`}
                                            {f === 'completed' && ` (${stats.completedCount})`}
                                            {f === 'failed'    && ` (${stats.failedCount})`}
                                            {f === 'pending'   && ` (${stats.pendingCount})`}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="projects-table-container" style={{ overflowX: 'auto' }}>
                                <table className="projects-table metrics-table">
                                    <thead>
                                        <tr>
                                            <th onClick={() => handleSort('file_path')} className="sortable-th">File <SortIcon col="file_path" /></th>
                                            <th onClick={() => handleSort('status')} className="sortable-th">Status <SortIcon col="status" /></th>
                                            <th onClick={() => handleSort('loc')} className="sortable-th">LOC <SortIcon col="loc" /></th>
                                            <th onClick={() => handleSort('complexity')} className="sortable-th">CC <SortIcon col="complexity" /></th>
                                            <th onClick={() => handleSort('essential_cc')} className="sortable-th">Essential CC <SortIcon col="essential_cc" /></th>
                                            <th onClick={() => handleSort('branch_count')} className="sortable-th">Branches <SortIcon col="branch_count" /></th>
                                            <th onClick={() => handleSort('halstead_effort')} className="sortable-th">HL Effort <SortIcon col="halstead_effort" /></th>
                                            <th onClick={() => handleSort('halstead_error')} className="sortable-th">Error Est. <SortIcon col="halstead_error" /></th>
                                            <th />
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredMetrics.length === 0 && (
                                            <tr>
                                                <td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '2rem' }}>
                                                    No files match your filter.
                                                </td>
                                            </tr>
                                        )}
                                        {filteredMetrics.map((m) => {
                                            const isExpanded = expandedRow === m.id;
                                            const fileName = m.file_path.split('/').pop() ?? m.file_path;
                                            const dirPath  = m.file_path.includes('/')
                                                ? m.file_path.substring(0, m.file_path.lastIndexOf('/'))
                                                : '';
                                            return (
                                                <>
                                                    <tr key={m.id} className={`metrics-row${isExpanded ? ' expanded' : ''}`}>
                                                        <td>
                                                            <div className="file-path-cell">
                                                                <span className="file-name">📄 {fileName}</span>
                                                                {dirPath && <span className="file-dir">{dirPath}</span>}
                                                            </div>
                                                        </td>
                                                        <td>
                                                            {m.status === 'COMPLETED' && <span className="status-badge active">✓ Done</span>}
                                                            {m.status === 'FAILED'    && <span className="status-badge error" title={m.error_message ?? ''}>✗ Failed</span>}
                                                            {m.status === 'PENDING'   && <span className="status-badge analyzing">⏳ Pending</span>}
                                                        </td>
                                                        <td className="num-cell">{fmtNum(m.metrics_json?.LOC_TOTAL, 0)}</td>
                                                        <td className="num-cell">{fmtNum(m.metrics_json?.CYCLOMATIC_COMPLEXITY)}</td>
                                                        <td className="num-cell">{fmtNum(m.metrics_json?.ESSENTIAL_COMPLEXITY)}</td>
                                                        <td className="num-cell">{fmtNum(m.metrics_json?.BRANCH_COUNT, 0)}</td>
                                                        <td className="num-cell">{fmtNum(m.metrics_json?.HALSTEAD_EFFORT, 0)}</td>
                                                        <td className="num-cell">{fmtNum(m.metrics_json?.HALSTEAD_ERROR_EST, 4)}</td>
                                                        <td>
                                                            {m.status === 'COMPLETED' && (
                                                                <button className="btn-outline-sm expand-btn" onClick={() => setExpandedRow(isExpanded ? null : m.id)}>
                                                                    {isExpanded ? '▲ Less' : '▼ More'}
                                                                </button>
                                                            )}
                                                            {m.status === 'FAILED' && m.error_message && (
                                                                <button className="btn-outline-sm expand-btn" onClick={() => setExpandedRow(isExpanded ? null : m.id)}>
                                                                    {isExpanded ? '▲' : '▼ Error'}
                                                                </button>
                                                            )}
                                                        </td>
                                                    </tr>

                                                    {/* Expanded detail panel */}
                                                    {isExpanded && m.status === 'COMPLETED' && m.metrics_json && (
                                                        <tr key={`${m.id}-detail`} className="metrics-detail-row">
                                                            <td colSpan={9}>
                                                                <div className="metrics-detail-grid">
                                                                    <div className="metrics-detail-section">
                                                                        <h4>📏 Lines of Code</h4>
                                                                        <div className="detail-kv-grid">
                                                                            <span>Total</span>          <span>{m.metrics_json.LOC_TOTAL}</span>
                                                                            <span>Executable</span>     <span>{m.metrics_json.LOC_EXECUTABLE}</span>
                                                                            <span>Comments</span>       <span>{m.metrics_json.LOC_COMMENTS}</span>
                                                                            <span>Blank</span>           <span>{m.metrics_json.LOC_BLANK}</span>
                                                                            <span>Code + Comment</span> <span>{m.metrics_json.LOC_CODE_AND_COMMENT}</span>
                                                                        </div>
                                                                    </div>
                                                                    <div className="metrics-detail-section">
                                                                        <h4>🔀 Complexity</h4>
                                                                        <div className="detail-kv-grid">
                                                                            <span>Cyclomatic (CC)</span>  <span>{fmtNum(m.metrics_json.CYCLOMATIC_COMPLEXITY, 2)}</span>
                                                                            <span>Essential CC</span>     <span>{fmtNum(m.metrics_json.ESSENTIAL_COMPLEXITY, 2)}</span>
                                                                            <span>Design CC</span>        <span>{fmtNum(m.metrics_json.DESIGN_COMPLEXITY, 2)}</span>
                                                                            <span>Branch Count</span>     <span>{m.metrics_json.BRANCH_COUNT}</span>
                                                                        </div>
                                                                    </div>
                                                                    <div className="metrics-detail-section">
                                                                        <h4>📐 Halstead Metrics</h4>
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
                                                                    <div className="metrics-detail-section">
                                                                        <h4>🔣 Operators &amp; Operands</h4>
                                                                        <div className="detail-kv-grid">
                                                                            <span>Operators (N1)</span>      <span>{m.metrics_json.NUM_OPERATORS}</span>
                                                                            <span>Unique Ops (n1)</span>     <span>{m.metrics_json.NUM_UNIQUE_OPERATORS}</span>
                                                                            <span>Operands (N2)</span>       <span>{m.metrics_json.NUM_OPERANDS}</span>
                                                                            <span>Unique Opnds (n2)</span>   <span>{m.metrics_json.NUM_UNIQUE_OPERANDS}</span>
                                                                        </div>
                                                                    </div>
                                                                </div>

                                                                {m.function_metrics && m.function_metrics.length > 0 && (
                                                                    <div className="function-metrics-section">
                                                                        <h4>⚡ Function-Level Metrics ({m.function_metrics.length} functions)</h4>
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
                                                                                    {m.function_metrics.map((fn, fi) => (
                                                                                        <tr key={fi}>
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
                                                            </td>
                                                        </tr>
                                                    )}

                                                    {isExpanded && m.status === 'FAILED' && (
                                                        <tr key={`${m.id}-err`} className="metrics-detail-row">
                                                            <td colSpan={9}>
                                                                <div style={{ padding: '1rem', background: 'rgba(239,68,68,0.07)', borderRadius: 8, color: '#ef4444' }}>
                                                                    <strong>Error:</strong> {m.error_message ?? 'Unknown error'}
                                                                </div>
                                                            </td>
                                                        </tr>
                                                    )}
                                                </>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </>
                )}
            </main>
        </div>
    );
}

export default MetricsResults;
