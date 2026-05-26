import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Sidebar from '../../components/layout/Sidebar';
import ProjectTabs from '../../components/Project/ProjectTabs';
import { getProject } from '../../services/projectService';
import type { ApiProject, RiskAssessmentFileResult, RiskAssessmentResponse, RiskLevel } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import './Project.css';
import './AnalysisResult.css';

const RISK_CACHE_TTL_MS = 1000 * 60 * 60 * 24;
const RISK_RESULT_CACHE_KEY = 'defexhunter:risk-assess:last-result:v2';
const SCAN_CACHE_KEY = 'defexhunter:sca:last-scan:v1';
const SCAN_CACHE_TTL_MS = 1000 * 60 * 60 * 24 * 7;

type RiskCacheEntry = {
    data: RiskAssessmentResponse;
    updatedAt: number;
};

type RiskCacheMap = Record<string, RiskCacheEntry>;

type ScanCacheEntry = {
    scanId: string;
    updatedAt: number;
};

type ScanCacheMap = Record<string, ScanCacheEntry>;

function readRiskCache(): RiskCacheMap {
    try {
        const raw = localStorage.getItem(RISK_RESULT_CACHE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as RiskCacheMap;
        const now = Date.now();
        const entries = Object.entries(parsed).filter(([, value]) => (
            typeof value.updatedAt === 'number'
            && value.data?.project_id
            && now - value.updatedAt <= RISK_CACHE_TTL_MS
        ));
        return Object.fromEntries(entries);
    } catch {
        return {};
    }
}

function writeRiskCache(cache: RiskCacheMap): void {
    try {
        localStorage.setItem(RISK_RESULT_CACHE_KEY, JSON.stringify(cache));
    } catch {
        // Best-effort caching only.
    }
}

function saveRiskResult(projectId: string, data: RiskAssessmentResponse): void {
    const cache = readRiskCache();
    cache[projectId] = { data, updatedAt: Date.now() };
    writeRiskCache(cache);
}

function getCachedRiskResult(projectId: string): RiskAssessmentResponse | null {
    const cache = readRiskCache();
    const data = cache[projectId]?.data ?? null;
    if (!data?.file_results || data.file_results.length === 0) return data;
    const hasExplanation = data.file_results.some((file) => {
        const explanation = typeof file.explanation === 'string' ? file.explanation.trim() : '';
        const keyFactors = Array.isArray(file.key_factors) ? file.key_factors : [];
        return explanation.length > 0 || keyFactors.length > 0;
    });
    return hasExplanation ? data : null;
}

function readScanCache(): ScanCacheMap {
    try {
        const raw = localStorage.getItem(SCAN_CACHE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as ScanCacheMap;
        const now = Date.now();
        const entries = Object.entries(parsed).filter(([, value]) => (
            typeof value.scanId === 'string'
            && value.scanId.length > 0
            && typeof value.updatedAt === 'number'
            && now - value.updatedAt <= SCAN_CACHE_TTL_MS
        ));
        return Object.fromEntries(entries);
    } catch {
        return {};
    }
}

function getCachedScanId(projectId: string): string | null {
    const cache = readScanCache();
    return cache[projectId]?.scanId ?? null;
}

type AnalysisNode = {
    name: string;
    path: string;
    children: AnalysisNode[];
    file?: RiskAssessmentFileResult;
    riskLevel: RiskLevel;
};

const riskPriority: Record<RiskLevel, number> = {
    VERY_HIGH: 5,
    HIGH: 4,
    MEDIUM: 3,
    LOW: 2,
    VERY_LOW: 1,
};

const toRiskClass = (level: RiskLevel): string => level.toLowerCase().replace('_', '-');

const formatRiskLabel = (level: RiskLevel): string => level.replace('_', ' ');

const formatScore = (value?: number): string => (typeof value === 'number' ? value.toFixed(2) : '—');

const formatExplanation = (file?: RiskAssessmentFileResult): string => {
    if (!file) return '—';
    const raw = file as unknown as Record<string, unknown>;

    const normalizeValue = (value: unknown): string | null => {
        if (typeof value === 'string' && value.trim()) return value.trim();
        if (Array.isArray(value)) {
            const parts = value
                .map((item) => normalizeValue(item))
                .filter((item): item is string => Boolean(item));
            return parts.length > 0 ? parts.join(' • ') : null;
        }
        if (value && typeof value === 'object') {
            const record = value as Record<string, unknown>;
            return normalizeValue(record.text ?? record.description ?? record.summary ?? record.message);
        }
        return null;
    };

    const candidates = [
        raw.explanation,
        raw.explaination,
        raw.explanations,
        raw.explainability,
        raw.rationale,
        raw.summary,
        raw.reason,
        raw.details,
    ];

    for (const value of candidates) {
        const normalized = normalizeValue(value);
        if (normalized) return normalized;
    }

    const keyFactors = raw.key_factors ?? raw.keyFactors;
    if (Array.isArray(keyFactors) && keyFactors.length > 0) {
        const descriptions = keyFactors
            .map((factor) => normalizeValue((factor as Record<string, unknown>)?.description))
            .filter((item): item is string => Boolean(item));
        if (descriptions.length > 0) return descriptions.join(' • ');
    }

    return '—';
};

type MutableNode = {
    name: string;
    path: string;
    children: MutableNode[];
    childrenMap: Map<string, MutableNode>;
    file?: RiskAssessmentFileResult;
};

function buildTree(fileResults: RiskAssessmentFileResult[]): AnalysisNode[] {
    const root: MutableNode = {
        name: 'root',
        path: '',
        children: [],
        childrenMap: new Map(),
    };

    const ensureChild = (parent: MutableNode, name: string, path: string): MutableNode => {
        const existing = parent.childrenMap.get(name);
        if (existing) return existing;
        const node: MutableNode = {
            name,
            path,
            children: [],
            childrenMap: new Map(),
        };
        parent.childrenMap.set(name, node);
        parent.children.push(node);
        return node;
    };

    fileResults.forEach((file) => {
        const parts = file.file_path.split('/');
        let current = root;
        let currentPath = '';

        parts.forEach((segment, index) => {
            currentPath = currentPath ? `${currentPath}/${segment}` : segment;
            const child = ensureChild(current, segment, currentPath);
            if (index === parts.length - 1) {
                child.file = file;
            }
            current = child;
        });
    });

    const finalize = (node: MutableNode): AnalysisNode => {
        if (node.children.length === 0 && node.file) {
            return {
                name: node.name,
                path: node.path,
                children: [],
                file: node.file,
                riskLevel: node.file.risk_level,
            };
        }

        const children = node.children.map(finalize);
        const maxChild = children.reduce<RiskLevel>((acc, child) => (
            riskPriority[child.riskLevel] > riskPriority[acc] ? child.riskLevel : acc
        ), 'VERY_LOW');

        return {
            name: node.name,
            path: node.path,
            children,
            riskLevel: maxChild,
        };
    };

    return root.children.map(finalize);
}

function AnalysisResult() {
    const navigate = useNavigate();
    const { id } = useParams<{ id: string }>();
    const { cache, setProjectEntry, ensureRiskAssessment } = useProjectFlow();
    const projectEntry = id ? cache[id] ?? null : null;

    const [project, setProject] = useState<ApiProject | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [runError, setRunError] = useState<string | null>(null);
    const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
    const [viewMode, setViewMode] = useState<'tree' | 'list'>('tree');
    const [analysisData, setAnalysisData] = useState<RiskAssessmentResponse | null>(null);
    const [statusMessage, setStatusMessage] = useState('Ready to run risk assessment.');
    const [isRunning, setIsRunning] = useState(false);

    useEffect(() => {
        if (!id) return;

        let active = true;
        const loadProject = async (): Promise<void> => {
            setIsLoading(true);
            setLoadError(null);
            try {
                const proj = await getProject(id);
                if (!active) return;
                setProject(proj);
            } catch (err: unknown) {
                if (!active) return;
                setLoadError(err instanceof Error ? err.message : 'Failed to load project.');
            } finally {
                if (active) setIsLoading(false);
            }
        };

        void loadProject();
        return () => {
            active = false;
        };
    }, [id]);

    useEffect(() => {
        if (!id) return;
        const cached = getCachedRiskResult(id);
        if (cached) {
            setAnalysisData(cached);
            setStatusMessage('Loaded cached risk assessment results.');
            setProjectEntry(id, {
                riskAssessment: cached,
                riskAssessmentStatus: 'completed',
            });
        }
    }, [id, setProjectEntry]);

    useEffect(() => {
        if (!projectEntry) return;
        if (projectEntry.riskAssessment) {
            setAnalysisData(projectEntry.riskAssessment);
            saveRiskResult(projectEntry.riskAssessment.project_id, projectEntry.riskAssessment);
        }
        if (projectEntry.riskAssessmentStatus === 'running') {
            setStatusMessage('Running fuzzy risk assessment...');
        }
        if (projectEntry.riskAssessmentStatus === 'completed') {
            setStatusMessage('Risk assessment completed.');
        }
        if (projectEntry.riskAssessmentError) {
            setRunError(projectEntry.riskAssessmentError);
        }
    }, [projectEntry]);

    const fileResults = useMemo(() => analysisData?.file_results ?? [], [analysisData]);

    const tree = useMemo(() => buildTree(fileResults), [fileResults]);

    const riskCounts = useMemo(() => {
        if (analysisData?.project_summary) {
            return {
                total: analysisData.project_summary.total_files,
                VERY_HIGH: analysisData.project_summary.very_high_risk_count,
                HIGH: analysisData.project_summary.high_risk_count,
                MEDIUM: analysisData.project_summary.medium_risk_count,
                LOW: analysisData.project_summary.low_risk_count,
                VERY_LOW: analysisData.project_summary.very_low_risk_count,
            };
        }
        return fileResults.reduce(
            (acc, file) => {
                acc.total += 1;
                acc[file.risk_level] += 1;
                return acc;
            },
            {
                total: 0,
                VERY_HIGH: 0,
                HIGH: 0,
                MEDIUM: 0,
                LOW: 0,
                VERY_LOW: 0,
            },
        );
    }, [analysisData, fileResults]);

     const runRiskAssessment = useCallback(async (): Promise<void> => {
         if (!id) return;
         setIsRunning(true);
         setRunError(null);
         try {
            const scanId = projectEntry?.scaScanId ?? getCachedScanId(id);
            if (!scanId) {
                setRunError('No SCA scan id found. Please run Static Analysis first so we can request risk assessment with scan_id.');
                setStatusMessage('Risk assessment requires a completed static analysis scan.');
                return;
            }
            const metricsReady = Boolean(projectEntry?.extractionStatus
                && projectEntry.extractionStatus.total > 0
                && (projectEntry.extractionStatus.pending === 0
                    || projectEntry.extractionStatus.completed + projectEntry.extractionStatus.failed >= projectEntry.extractionStatus.total));
            const scaReady = projectEntry?.scaStatus === 'completed';
            if (!metricsReady || !scaReady) {
                setRunError('Metrics extraction and static analysis must complete before running risk assessment.');
                setStatusMessage('Waiting for metrics and static analysis to finish.');
                return;
            }
            await ensureRiskAssessment(id);
        } finally {
            setIsRunning(false);
        }
    }, [ensureRiskAssessment, id, projectEntry]);

    useEffect(() => {
        if (!id || !projectEntry) return;
        if (!projectEntry.riskAssessment && projectEntry.riskAssessmentStatus !== 'running') {
            void ensureRiskAssessment(id);
        }
    }, [ensureRiskAssessment, id, projectEntry]);

    const toggleRow = (path: string) => {
        setExpandedRows((prev) => {
            const next = new Set(prev);
            if (next.has(path)) {
                next.delete(path);
            } else {
                next.add(path);
            }
            return next;
        });
    };

    const renderNodeRow = (node: AnalysisNode, level = 0): React.JSX.Element => {
        const hasChildren = node.children.length > 0;
        const isExpanded = expandedRows.has(node.path);
        const isFile = Boolean(node.file);
        const fileName = isFile ? node.name : `${node.name}/`;
        const dirPath = isFile && node.file?.file_path.includes('/')
            ? node.file.file_path.substring(0, node.file.file_path.lastIndexOf('/'))
            : '';

        return (
            <Fragment key={node.path}>
                <tr className={`analysis-asset-row level-${level}`} key={node.path}>
                    <td>
                        <div style={{ paddingLeft: `${level * 18}px`, display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {hasChildren ? (
                                <span
                                    onClick={() => toggleRow(node.path)}
                                    className={`analysis-expand-arrow ${isExpanded ? 'expanded' : ''}`}
                                    role="button"
                                    aria-label={isExpanded ? 'Collapse folder' : 'Expand folder'}
                                >
                                    <svg width="12" height="12" viewBox="0 0 12 12" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M4 2L8 6L4 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                                    </svg>
                                </span>
                            ) : (
                                <span style={{ width: '20px', display: 'inline-block' }} />
                            )}
                            <div>
                                <div className="analysis-asset-name">{fileName}</div>
                                {dirPath && <div className="analysis-asset-sub">{dirPath}</div>}
                            </div>
                        </div>
                    </td>
                    <td>
                        <span className={`analysis-badge ${toRiskClass(node.riskLevel)}`}>{formatRiskLabel(node.riskLevel)}</span>
                    </td>
                    <td>{isFile ? formatScore(node.file?.risk_score) : '—'}</td>
                    <td className="analysis-explanation">{isFile ? formatExplanation(node.file) : '—'}</td>
                </tr>
                {hasChildren && isExpanded && node.children.map((child) => renderNodeRow(child, level + 1))}
            </Fragment>
        );
    };

    if (isLoading) {
        return (
            <div className="dashboard-container">
                <Sidebar />
                <main className="dashboard-main" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⏳</div>
                        Loading analysis results…
                    </div>
                </main>
            </div>
        );
    }

    if (loadError || !project) {
        return (
            <div className="dashboard-container">
                <Sidebar />
                <main className="dashboard-main" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ textAlign: 'center' }}>
                        <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>⚠️</div>
                        <p style={{ color: 'var(--danger, #ef4444)', marginBottom: '1rem' }}>{loadError ?? 'Project not found.'}</p>
                        <button className="btn-outline-sm" onClick={() => { void navigate('/project'); }}>Back to Projects</button>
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
                        <div className="repo-icon" />
                        <div>
                            <h2 className="breadcrumb-title">Analysis Result</h2>
                            <p className="breadcrumb-repo">
                                <a href={`https://github.com/${project.repo_full_name}`} target="_blank" rel="noopener noreferrer" style={{ color: 'inherit' }}>
                                    {project.repo_full_name}
                                </a>
                                {project && <> &bull; Branch: <strong>{project.branch}</strong></>}
                            </p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button className="btn-outline-sm" onClick={() => { void navigate(`/project/${project.id}`); }}>← Project Overview</button>
                    </div>
                </div>

                <ProjectTabs />
                <div className="content-card analysis-results-card">
                     <div className="card-header-flex" style={{ marginBottom: '1rem' }}>
                         <div>
                             <h3>Analysis Results</h3>
                             <p className="light-text">Directory view with file-level risk and explanations.</p>
                         </div>
                         <div className="analysis-view-toggle">
                            <button
                                className={`btn-outline-sm${viewMode === 'tree' ? ' active-filter' : ''}`}
                                onClick={() => setViewMode('tree')}
                            >
                                Directory View
                            </button>
                            <button
                                className={`btn-outline-sm${viewMode === 'list' ? ' active-filter' : ''}`}
                                onClick={() => setViewMode('list')}
                            >
                                File List
                            </button>
                            <button
                                className="btn-primary-sm"
                                onClick={() => { void runRiskAssessment(); }}
                                disabled={isRunning}
                            >
                                {isRunning ? 'Running...' : 'Run Assessment'}
                            </button>
                         </div>
                     </div>
                     <p className="light-text" style={{ marginBottom: '0.75rem' }}>{statusMessage}</p>
                     {runError && (
                        <div style={{ padding: '0.75rem 1rem', color: 'var(--danger, #ef4444)', background: 'rgba(239,68,68,0.08)', borderRadius: 8, marginBottom: '1rem' }}>
                            {runError}
                        </div>
                     )}
                     <div className="analysis-summary-row">
                         <span className="analysis-summary-chip">Total files: {riskCounts.total}</span>
                         <span className="analysis-summary-chip">Very high: {riskCounts.VERY_HIGH}</span>
                         <span className="analysis-summary-chip">High: {riskCounts.HIGH}</span>
                         <span className="analysis-summary-chip">Medium: {riskCounts.MEDIUM}</span>
                         <span className="analysis-summary-chip">Low: {riskCounts.LOW}</span>
                     </div>
                     {fileResults.length === 0 ? (
                        <div className="content-card" style={{ marginBottom: 0, textAlign: 'center' }}>
                            <div style={{ fontSize: '2rem', marginBottom: '0.5rem' }}>📁</div>
                            <h4>No analysis results yet</h4>
                            <p className="light-text">Run the assessment to populate file-level risk results.</p>
                        </div>
                     ) : (
                        <div className="projects-table-container" style={{ overflowX: 'auto' }}>
                            <table className="analysis-table">
                                <thead>
                                    <tr>
                                        <th>Asset</th>
                                        <th>Risk Level</th>
                                        <th>Risk Score</th>
                                        <th>Explanation</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {viewMode === 'tree'
                                        ? tree.map((node) => renderNodeRow(node))
                                        : fileResults.map((file) => {
                                            const fileName = file.file_path.split('/').pop() ?? file.file_path;
                                            const dirPath = file.file_path.includes('/')
                                                ? file.file_path.substring(0, file.file_path.lastIndexOf('/'))
                                                : '';
                                            return (
                                                <tr key={file.file_path} className="analysis-asset-row">
                                                    <td>
                                                        <div>
                                                            <div className="analysis-asset-name">{fileName}</div>
                                                            {dirPath && <div className="analysis-asset-sub">{dirPath}</div>}
                                                        </div>
                                                    </td>
                                                    <td>
                                                        <span className={`analysis-badge ${toRiskClass(file.risk_level)}`}>
                                                            {formatRiskLabel(file.risk_level)}
                                                        </span>
                                                    </td>
                                                    <td>{formatScore(file.risk_score)}</td>
                                                    <td className="analysis-explanation">{formatExplanation(file)}</td>
                                                </tr>
                                            );
                                        })}
                                </tbody>
                            </table>
                        </div>
                     )}
                 </div>
            </main>
        </div>
    );
}

export default AnalysisResult;

