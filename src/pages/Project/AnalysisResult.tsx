import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useNavigate, useOutletContext, useParams } from 'react-router-dom';
import { FaChartPie, FaClock, FaExclamationTriangle, FaFileAlt, FaFileCode, FaFilePdf, FaFolder, FaListUl, FaShieldAlt, FaSitemap } from 'react-icons/fa';
import { getExtractionStatus, getSavedRiskAssessment, riskAssessProject } from '../../services/projectService';
import { getLatestScan } from '../../services/scaMlService';
import { downloadCombinedReport } from '../../services/reportService';
import { getApiErrorMessage } from '../../services/apiClient';
import type { JM1Metrics, ReportExportFormat, RiskAssessmentFileResult, RiskAssessmentResponse, RiskLevel, ScaIssue, ScaScanResult } from '../../types';
import { useProjectFlow } from '../../context/ProjectFlowContext';
import { getCachedScaScanId, saveCachedScaScanId } from '../../utils/projectFlowCache';
import { isScaScanDisplayReady } from '../../utils/scaReadiness';
import { ExcelExportButton, type ExcelRow } from '../../components/common/ExcelExportControls';
import AnalysisFailureState from '../../components/Project/AnalysisFailureState';
import { getAnalysisFailureMessage } from '../../utils/analysisFailures';
import type { ProjectOutletContext } from './ProjectLayout';
import './Project.css';
import './AnalysisResult.css';
import Loading from '../../components/common/Loading';

const RISK_CACHE_TTL_MS = 1000 * 60 * 60 * 24;
const RISK_RESULT_CACHE_KEY = 'defexhunter:risk-assess:last-result:v2';

type RiskCacheEntry = {
    data: RiskAssessmentResponse;
    updatedAt: number;
};

type RiskCacheMap = Record<string, RiskCacheEntry>;
type AnalysisSortKey = 'file_path' | 'risk_level' | 'risk_score' | 'defect_probability' | 'confidence';
type SortDir = 'asc' | 'desc';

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

const toRiskClass = (level: RiskLevel): string => `risk-${level.toLowerCase().replace('_', '-')}`;

const formatRiskLabel = (level: RiskLevel): string => level.replace('_', ' ');

const formatScore = (value?: number): string => (typeof value === 'number' ? value.toFixed(2) : '—');

const riskLevels: RiskLevel[] = ['VERY_HIGH', 'HIGH', 'MEDIUM', 'LOW', 'VERY_LOW'];

const metricExportFields: Array<[keyof JM1Metrics, string]> = [
    ['LOC_TOTAL', 'LOC Total'],
    ['LOC_EXECUTABLE', 'LOC Executable'],
    ['LOC_COMMENTS', 'LOC Comments'],
    ['LOC_BLANK', 'LOC Blank'],
    ['LOC_CODE_AND_COMMENT', 'LOC Code & Comment'],
    ['CYCLOMATIC_COMPLEXITY', 'Cyclomatic Complexity'],
    ['ESSENTIAL_COMPLEXITY', 'Essential Complexity'],
    ['DESIGN_COMPLEXITY', 'Design Complexity'],
    ['BRANCH_COUNT', 'Branch Count'],
    ['NUM_OPERATORS', 'Num Operators (N1)'],
    ['NUM_UNIQUE_OPERATORS', 'Num Unique Operators (n1)'],
    ['NUM_OPERANDS', 'Num Operands (N2)'],
    ['NUM_UNIQUE_OPERANDS', 'Num Unique Operands (n2)'],
    ['HALSTEAD_VOLUME', 'Halstead Volume'],
    ['HALSTEAD_DIFFICULTY', 'Halstead Difficulty'],
    ['HALSTEAD_EFFORT', 'Halstead Effort'],
    ['HALSTEAD_ERROR_EST', 'Halstead Error Est. (B)'],
    ['HALSTEAD_LENGTH', 'Halstead Length (N)'],
    ['HALSTEAD_LEVEL', 'Halstead Level'],
    ['HALSTEAD_PROG_TIME', 'Halstead Prog Time (s)'],
    ['HALSTEAD_CONTENT', 'Halstead Content'],
];

const normalizeFilePath = (value: string): string => value.replace(/\\/g, '/').replace(/^\/+/, '').toLowerCase();

const parseScaIssueFilePath = (value: string): string => {
    const lastColon = value.lastIndexOf(':');
    if (lastColon > -1 && /^\d+$/.test(value.slice(lastColon + 1))) {
        return value.slice(0, lastColon);
    }
    return value;
};

const getScaSeverityBucket = (severity: string): 'critical' | 'warning' | 'note' => {
    const normalized = severity.toLowerCase();
    if (normalized === 'critical' || normalized === 'high' || normalized === 'error') return 'critical';
    if (normalized === 'warning' || normalized === 'medium' || normalized === 'moderate') return 'warning';
    return 'note';
};

const isEmptyDisplayValue = (value: string): boolean => value === '—' || value.trim() === '-';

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
    const { project, workflowStatus, refreshWorkflowStatus } = useOutletContext<ProjectOutletContext>();
    const { cache, setProjectEntry } = useProjectFlow();
    const projectEntry = id ? cache[id] ?? null : null;
    const workflowRiskStatus = workflowStatus?.workflow.steps.risk.status;
    const isRiskWorkflowRunning = workflowRiskStatus === 'running' || workflowRiskStatus === 'queued' || workflowRiskStatus === 'stale';
    const isRiskCacheRunning = projectEntry?.riskAssessmentStatus === 'running';
    const initialAnalysisData = isRiskWorkflowRunning || isRiskCacheRunning
        ? null
        : projectEntry?.riskAssessment ?? (id ? getCachedRiskResult(id) : null);

    const [isLoading, setIsLoading] = useState(() => !initialAnalysisData);
    const [runError, setRunError] = useState<string | null>(null);
    const [expandedRows, setExpandedRows] = useState<Set<string>>(new Set());
    const [viewMode, setViewMode] = useState<'tree' | 'list'>('tree');
    const [sortKey, setSortKey] = useState<AnalysisSortKey>('risk_score');
    const [sortDir, setSortDir] = useState<SortDir>('desc');
    const [searchQuery, setSearchQuery] = useState('');
    const [analysisData, setAnalysisData] = useState<RiskAssessmentResponse | null>(initialAnalysisData);
    const [isAnalysisVisible, setIsAnalysisVisible] = useState(() => Boolean(initialAnalysisData));
    const [isRunning, setIsRunning] = useState(false);
    const [reportDownloadingFormat, setReportDownloadingFormat] = useState<ReportExportFormat | null>(null);
    const [reportDownloadError, setReportDownloadError] = useState<string | null>(null);
    const [availableScanId, setAvailableScanId] = useState<string | null>(null);
    const hasRefreshedPrerequisitesRef = useRef(false);
    const savedRiskFetchInFlightRef = useRef(false);

    useEffect(() => {
        hasRefreshedPrerequisitesRef.current = false;
    }, [id]);

    const executeRiskAssessment = useCallback(async (projectId: string, scanId: string): Promise<void> => {
        setIsRunning(true);
        setRunError(null);
        setProjectEntry(projectId, { riskAssessmentStatus: 'running', riskAssessmentError: null });

        try {
            const result = await riskAssessProject(projectId, scanId);
            setAnalysisData(result);
            saveRiskResult(projectId, result);
            setProjectEntry(projectId, {
                riskAssessment: result,
                riskAssessmentStatus: 'completed',
            });
            await refreshWorkflowStatus().catch(() => {});
        } catch (err: unknown) {
            const message = getApiErrorMessage(err, 'Failed to run risk assessment.', 'risk');
            setRunError(message);
            setProjectEntry(projectId, {
                riskAssessmentStatus: 'error',
                riskAssessmentError: message,
            });
        } finally {
            setIsRunning(false);
        }
    }, [refreshWorkflowStatus, setProjectEntry]);

    const handleReportDownload = useCallback(async (format: ReportExportFormat): Promise<void> => {
        if (!id) return;

        setReportDownloadingFormat(format);
        setReportDownloadError(null);
        const reportStep = workflowStatus?.workflow.steps.report;
        if (reportStep && (reportStep.status !== 'ready' || !workflowStatus?.artifacts.combined_report_available)) {
            setReportDownloadError(reportStep.error_message ?? 'Full report is not ready yet.');
            setReportDownloadingFormat(null);
            return;
        }

        try {
            await downloadCombinedReport(id, format, project?.repo_full_name || project?.name);
        } catch (err: unknown) {
            setReportDownloadError(getApiErrorMessage(err, 'Failed to export combined report.', 'report'));
        } finally {
            setReportDownloadingFormat(null);
        }
    }, [id, project, workflowStatus]);

    useEffect(() => {
        if (!id) return;
        if (isRiskWorkflowRunning || isRiskCacheRunning) {
            setAnalysisData(null);
            setIsAnalysisVisible(false);
            setIsLoading(true);
            return;
        }
        const cached = getCachedRiskResult(id);
        if (cached) {
            setAnalysisData(cached);
            setProjectEntry(id, {
                riskAssessment: cached,
                riskAssessmentStatus: 'completed',
            });
        }
        setIsLoading(false);
    }, [id, isRiskCacheRunning, isRiskWorkflowRunning, setProjectEntry]);

    useEffect(() => {
        if (!projectEntry) return;
        if (projectEntry.riskAssessmentStatus === 'running') {
            setAnalysisData(null);
            setIsAnalysisVisible(false);
            setIsLoading(true);
            return;
        }
        if (projectEntry.riskAssessment) {
            setAnalysisData(projectEntry.riskAssessment);
            saveRiskResult(projectEntry.riskAssessment.project_id, projectEntry.riskAssessment);
            setIsLoading(false);
        }
        if (projectEntry.riskAssessmentError) {
            setRunError(projectEntry.riskAssessmentError);
        }
    }, [projectEntry]);

    useEffect(() => {
        setIsRunning(isRiskWorkflowRunning);
        if (isRiskWorkflowRunning) {
            setAnalysisData(null);
            setIsAnalysisVisible(false);
            setIsLoading(true);
        }
    }, [isRiskWorkflowRunning]);

    useEffect(() => {
        if (!analysisData) {
            setIsAnalysisVisible(false);
            return;
        }

        const timer = window.setTimeout(() => {
            setIsAnalysisVisible(true);
        }, 100);
        return () => window.clearTimeout(timer);
    }, [analysisData]);

    useEffect(() => {
        if (!id || analysisData || workflowRiskStatus !== 'ready' || isRiskCacheRunning || savedRiskFetchInFlightRef.current) return;
        const scanId = workflowStatus?.artifacts.latest_sca_scan_id ?? workflowStatus?.workflow.steps.sca.artifact_id ?? null;
        savedRiskFetchInFlightRef.current = true;
        void getSavedRiskAssessment(id, scanId)
            .then((saved) => {
                setAnalysisData(saved);
                saveRiskResult(id, saved);
                setProjectEntry(id, {
                    riskAssessment: saved,
                    riskAssessmentStatus: 'completed',
                    riskAssessmentError: null,
                });
            })
            .catch((err: unknown) => {
                setRunError(getApiErrorMessage(err, 'Failed to load saved risk assessment.', 'risk'));
            })
            .finally(() => {
                savedRiskFetchInFlightRef.current = false;
            });
    }, [analysisData, id, isRiskCacheRunning, setProjectEntry, workflowRiskStatus, workflowStatus]);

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

    const sortedFileResults = useMemo(() => (
        [...fileResults].sort((a, b) => b.risk_score - a.risk_score)
    ), [fileResults]);

    const sortedAnalysisFiles = useMemo(() => {
        const normalizedQuery = searchQuery.trim().toLowerCase();
        return fileResults.filter((file) => {
            if (!normalizedQuery) return true;
            const fileName = file.file_path.split('/').pop() ?? file.file_path;
            return file.file_path.toLowerCase().includes(normalizedQuery)
                || fileName.toLowerCase().includes(normalizedQuery)
                || formatExplanation(file).toLowerCase().includes(normalizedQuery);
        }).sort((a, b) => {
            let aVal: number | string = 0;
            let bVal: number | string = 0;

            switch (sortKey) {
                case 'file_path':
                    aVal = (a.file_path.split('/').pop() ?? a.file_path).toLowerCase();
                    bVal = (b.file_path.split('/').pop() ?? b.file_path).toLowerCase();
                    break;
                case 'risk_level':
                    aVal = riskPriority[a.risk_level];
                    bVal = riskPriority[b.risk_level];
                    break;
                case 'risk_score':
                    aVal = a.risk_score;
                    bVal = b.risk_score;
                    break;
                case 'defect_probability':
                    aVal = a.defect_probability;
                    bVal = b.defect_probability;
                    break;
                case 'confidence':
                    aVal = a.confidence;
                    bVal = b.confidence;
                    break;
            }

            if (aVal < bVal) return sortDir === 'asc' ? -1 : 1;
            if (aVal > bVal) return sortDir === 'asc' ? 1 : -1;
            return a.file_path.localeCompare(b.file_path);
        });
    }, [fileResults, searchQuery, sortDir, sortKey]);

    const topRiskFiles = useMemo(() => sortedFileResults.slice(0, 3), [sortedFileResults]);

    const riskDistribution = useMemo(() => (
        riskLevels.map((level) => ({
            level,
            count: riskCounts[level],
            percent: riskCounts.total > 0 ? Math.round((riskCounts[level] / riskCounts.total) * 100) : 0,
        }))
    ), [riskCounts]);

    const summary = analysisData?.project_summary;
    const overallRiskLevel = summary?.overall_risk_level ?? topRiskFiles[0]?.risk_level ?? 'VERY_LOW';
    const overallRiskScore = summary?.overall_risk_score ?? topRiskFiles[0]?.risk_score;

    const buildRiskAnalysisExport = useCallback(() => {
            const metricsByPath = new Map(
                (projectEntry?.metrics ?? []).map((metric) => [normalizeFilePath(metric.file_path), metric]),
            );
            const predictionsByPath = new Map(
                (projectEntry?.mlPrediction?.predictions ?? []).map((prediction) => [normalizeFilePath(prediction.file_path), prediction]),
            );
            const issuesByPath = new Map<string, ScaIssue[]>();
            (projectEntry?.scaScan?.issues ?? []).forEach((issue) => {
                const key = normalizeFilePath(parseScaIssueFilePath(issue.file));
                const existing = issuesByPath.get(key) ?? [];
                existing.push(issue);
                issuesByPath.set(key, existing);
            });

            const rows: ExcelRow[] = fileResults.map((file) => {
                const key = normalizeFilePath(file.file_path);
                const metric = metricsByPath.get(key);
                const prediction = predictionsByPath.get(key);
                const scaIssues = issuesByPath.get(key) ?? [];
                const issueCounts = scaIssues.reduce(
                    (acc, issue) => {
                        acc.total += 1;
                        acc[getScaSeverityBucket(issue.severity)] += 1;
                        return acc;
                    },
                    { total: 0, critical: 0, warning: 0, note: 0 },
                );
                const metricsJson = metric?.metrics_json;
                const metricValues = Object.fromEntries(
                    metricExportFields.map(([field, label]) => [label, metricsJson?.[field] ?? '']),
                );
                const keyFactors = file.key_factors
                    ?.map((factor) => `${factor.variable}: ${factor.dominant_state} (${formatScore(factor.dominant_degree)})`)
                    .join(' | ') ?? '';

                return {
                    'File Path': file.file_path,
                    'File Name': file.file_path.split('/').pop() ?? file.file_path,
                    'Directory': file.file_path.includes('/') ? file.file_path.substring(0, file.file_path.lastIndexOf('/')) : '',
                    'Commit SHA': metric?.commit_sha ?? project?.last_commit_sha ?? '',
                    'Metrics Status': metric?.status ?? '',
                    'Metrics Error': metric?.error_message ?? '',
                    'Metrics Extracted At': metric?.created_at ?? '',
                    ...metricValues,
                    'Defect Probability': prediction?.defect_probability ?? file.defect_probability ?? '',
                    'ML Prediction': prediction ? (prediction.is_defective ? 'Defective' : 'Clean') : '',
                    'SCA Issues Total': issueCounts.total,
                    'SCA Critical Issues': issueCounts.critical,
                    'SCA Warning Issues': issueCounts.warning,
                    'SCA Note Issues': issueCounts.note,
                    'Risk Level': formatRiskLabel(file.risk_level),
                    'Risk Score': file.risk_score,
                    'Risk Confidence': file.confidence,
                    'Is Outlier': file.outlier_info?.is_outlier ?? '',
                    'Outlier Type': file.outlier_info?.outlier_type ?? '',
                    'Outlier Direction': file.outlier_info?.outlier_direction ?? '',
                    'Risk Explanation': formatExplanation(file),
                    'Key Factors': keyFactors,
                };
            });

            const safeName = (project?.name || project?.repo_full_name || id || 'project').replace(/[\\/:*?"<>|]/g, '_');
            return {
                rows,
                sheetName: 'Risk Analysis',
                fileName: `${safeName} - Risk Analysis.xlsx`,
            };
    }, [fileResults, id, project, projectEntry]);

    const refreshPrerequisites = useCallback(async (): Promise<{
        metricsReady: boolean;
        scaReady: boolean;
        scanId: string | null;
    }> => {
        if (!id) return { metricsReady: false, scaReady: false, scanId: null };

        const [extractionStatus, latestScan] = await Promise.all([
            getExtractionStatus(id).catch(() => null),
            getLatestScan(id).catch(() => null),
        ]);

        const scan: ScaScanResult | null = latestScan;
        let scanId = scan?.scan_id
            ?? scan?.id
            ?? workflowStatus?.artifacts.latest_sca_scan_id
            ?? workflowStatus?.workflow.steps.sca.artifact_id
            ?? projectEntry?.scaScanId
            ?? getCachedScaScanId(id);

        if (scan) {
            scanId = scan.scan_id ?? scan.id ?? scanId;
        }

        if (scanId) {
            saveCachedScaScanId(id, scanId);
        }
        setAvailableScanId(scanId ?? null);

        const metricsReady = Boolean(extractionStatus
            && extractionStatus.total > 0
            && (extractionStatus.pending === 0
                || extractionStatus.completed + extractionStatus.failed >= extractionStatus.total));
        const workflowScaReady = workflowStatus?.workflow.steps.sca.status === 'ready';
        const scaReady = scan?.status === 'completed' || projectEntry?.scaStatus === 'completed' || workflowScaReady;

        const nextScan = scan ?? projectEntry?.scaScan ?? null;
        const existingScanId = projectEntry?.scaScan?.scan_id ?? projectEntry?.scaScan?.id ?? projectEntry?.scaScanId ?? null;
        const nextScanId = nextScan?.scan_id ?? nextScan?.id ?? scanId ?? null;
        const existingScanReady = isScaScanDisplayReady(projectEntry?.scaScan);
        const nextScanReady = isScaScanDisplayReady(nextScan);
        const shouldUpdateScanPayload = Boolean(nextScan)
            && (
                !projectEntry?.scaScan
                || existingScanId !== nextScanId
                || projectEntry.scaScan.status !== nextScan?.status
                || (!existingScanReady && nextScanReady)
            );

        setProjectEntry(id, {
            extractionStatus,
            scaScanId: scanId ?? null,
            scaStatus: scan?.status ?? projectEntry?.scaStatus ?? null,
            ...(shouldUpdateScanPayload ? { scaScan: nextScan } : {}),
        });

        return { metricsReady, scaReady, scanId: scanId ?? null };
    }, [id, projectEntry, setProjectEntry, workflowStatus]);

    useEffect(() => {
        if (!id || analysisData || isRiskCacheRunning || isRiskWorkflowRunning) return;
        if (hasRefreshedPrerequisitesRef.current) return;
        hasRefreshedPrerequisitesRef.current = true;
        void refreshPrerequisites().then(async ({ metricsReady, scaReady, scanId }) => {
            if (metricsReady && scaReady && scanId) {
                try {
                    const saved = await getSavedRiskAssessment(id, scanId);
                    setAnalysisData(saved);
                    saveRiskResult(id, saved);
                    setProjectEntry(id, {
                        riskAssessment: saved,
                        riskAssessmentStatus: 'completed',
                        riskAssessmentError: null,
                    });
                    return;
                } catch {
                    // Risk assessment not generated yet
                }
                return;
            }
        });
    }, [analysisData, executeRiskAssessment, id, isRiskCacheRunning, isRiskWorkflowRunning, projectEntry, refreshPrerequisites, setProjectEntry]);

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

    const handleSort = (key: AnalysisSortKey): void => {
        if (sortKey === key) {
            setSortDir((current) => (current === 'asc' ? 'desc' : 'asc'));
            return;
        }
        setSortKey(key);
        setSortDir(key === 'file_path' ? 'asc' : 'desc');
    };

    const SortIcon = ({ col }: { col: AnalysisSortKey }) => {
        if (sortKey !== col) return <span className="sort-icon neutral">↕</span>;
        return <span className="sort-icon active">{sortDir === 'asc' ? '↑' : '↓'}</span>;
    };

    const effectiveScanId = availableScanId
        ?? workflowStatus?.artifacts.latest_sca_scan_id
        ?? workflowStatus?.workflow.steps.sca.artifact_id
        ?? projectEntry?.scaScanId
        ?? null;
    const failedPrerequisiteSteps = workflowStatus
        ? [workflowStatus.workflow.steps.metrics, workflowStatus.workflow.steps.ml, workflowStatus.workflow.steps.sca, workflowStatus.workflow.steps.risk]
            .filter((step) => step.status === 'failed')
        : [];
    const workflowSteps = workflowStatus?.workflow.steps;
    const canRetryRisk = id && effectiveScanId
        && [workflowSteps?.metrics, workflowSteps?.ml, workflowSteps?.sca].every((step) => step?.status === 'ready');
    const riskFailureMessage = !analysisData && (
        failedPrerequisiteSteps.length > 0
        || projectEntry?.riskAssessmentStatus === 'error'
        || workflowRiskStatus === 'failed'
    )
        ? getAnalysisFailureMessage(
            'Risk assessment could not run because required analysis results are unavailable.',
            projectEntry?.riskAssessmentError,
            ...failedPrerequisiteSteps.map((step) => step.error_message),
            runError,
        )
        : null;
    const loadingMessage = 'Fuzzy logic analysis is currently in progress';
    const showMissingScanHint = !effectiveScanId
        && !isRiskWorkflowRunning
        && !isRiskCacheRunning
        && workflowRiskStatus !== 'ready'
        && !isLoading;

    const renderNodeRow = (node: AnalysisNode, level = 0): React.JSX.Element => {
        const hasChildren = node.children.length > 0;
        const isExpanded = expandedRows.has(node.path);
        const file = node.file;
        const isFile = Boolean(file);
        const fileName = isFile ? node.name : `${node.name}/`;
        const dirPath = file?.file_path.includes('/')
            ? file.file_path.substring(0, file.file_path.lastIndexOf('/'))
            : '';
        const explanation = file ? formatExplanation(file) : '—';

        return (
            <Fragment key={node.path}>
                <tr className={`analysis-asset-row level-${level}`} key={node.path}>
                    <td data-label="File">
                        <div className="analysis-asset-cell" style={{ '--analysis-depth': level } as CSSProperties}>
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
                            <span className={`analysis-asset-icon ${isFile ? 'file' : 'folder'}`}>
                                {isFile ? <FaFileCode aria-hidden="true" /> : <FaFolder aria-hidden="true" />}
                            </span>
                            <div>
                                <div className="analysis-asset-name">{fileName}</div>
                                {dirPath && <div className="analysis-asset-sub">{dirPath}</div>}
                            </div>
                        </div>
                    </td>
                    <td data-label="Risk Level">
                        <span className={`analysis-badge ${toRiskClass(node.riskLevel)}`}>{formatRiskLabel(node.riskLevel)}</span>
                    </td>
                    <td data-label="Explanation" className="analysis-explanation">
                        <span className={`analysis-explanation-content ${isEmptyDisplayValue(explanation) ? 'empty' : ''}`}>{explanation}</span>
                    </td>
                    <td data-label="Action">
                        {file ? (
                            <button
                                className="btn-action ml-details-btn"
                                onClick={() => { void navigate(`/project/${id}/analysis/${encodeURIComponent(file.file_path)}`); }}
                            >
                                View Details
                            </button>
                        ) : '—'}
                    </td>
                </tr>
                {hasChildren && isExpanded && node.children.map((child) => renderNodeRow(child, level + 1))}
            </Fragment>
        );
    };

    if (riskFailureMessage) {
        return (
            <>
                <div className="analysis-page-header">
                    <div>
                        <h2 className="breadcrumb-title">Fuzzy Logic Analysis</h2>
                        <p className="breadcrumb-repo">
                            Fuzzy risk scoring that combines metrics, ML predictions, and static analysis signals.
                        </p>
                    </div>
                </div>
                <AnalysisFailureState
                    title="Risk assessment blocked"
                    message={riskFailureMessage}
                    onRetry={canRetryRisk ? () => { void executeRiskAssessment(id, effectiveScanId); } : undefined}
                />
            </>
        );
    }

    if (!analysisData || !isAnalysisVisible) {
        return (
            <>
                <div className="analysis-page-header">
                    <div>
                        <h2 className="breadcrumb-title">Fuzzy Logic Analysis</h2>
                        <p className="breadcrumb-repo">
                            Fuzzy risk scoring that combines metrics, ML predictions, and static analysis signals.
                        </p>
                    </div>
                </div>
                <div className="content-card project-state-card">
                    <Loading message={loadingMessage} fullscreen={false} />
                    {showMissingScanHint && (
                        <p className="light-text" style={{ textAlign: 'center', marginTop: '-1rem', marginBottom: '2rem' }}>
                            Complete static analysis first to enable risk assessment.
                        </p>
                    )}
                </div>
            </>
        );
    }

    return (
        <>
                <div className="analysis-page-header">
                    <div>
                        <h2 className="breadcrumb-title">Fuzzy Logic Analysis</h2>
                        <p className="breadcrumb-repo">
                            Fuzzy risk scoring that combines metrics, ML predictions, and static analysis signals.
                        </p>
                    </div>
                    <div className="analysis-header-actions">
                        <button
                            className="btn-outline-sm analysis-report-download-btn"
                            type="button"
                            onClick={() => { void handleReportDownload('pdf'); }}
                            disabled={reportDownloadingFormat !== null || workflowStatus?.workflow.steps.report.status !== 'ready' || !workflowStatus?.artifacts.combined_report_available}
                            title={workflowStatus?.workflow.steps.report.error_message ?? 'Download full report as PDF'}
                        >
                            <FaFilePdf aria-hidden="true" />
                            <span>{reportDownloadingFormat === 'pdf' ? 'Downloading...' : 'Download PDF'}</span>
                        </button>
                        <button
                            className="btn-outline-sm analysis-report-download-btn"
                            type="button"
                            onClick={() => { void handleReportDownload('docx'); }}
                            disabled={reportDownloadingFormat !== null || workflowStatus?.workflow.steps.report.status !== 'ready' || !workflowStatus?.artifacts.combined_report_available}
                            title={workflowStatus?.workflow.steps.report.error_message ?? 'Download full report as DOCX'}
                        >
                            <FaFileAlt aria-hidden="true" />
                            <span>{reportDownloadingFormat === 'docx' ? 'Downloading...' : 'Download DOCX'}</span>
                        </button>
                        <div className={`analysis-overall-pill ${toRiskClass(overallRiskLevel)}`}>
                            <FaShieldAlt aria-hidden="true" />
                            <span>{formatRiskLabel(overallRiskLevel)}</span>
                            <strong>{formatScore(overallRiskScore)}</strong>
                        </div>
                    </div>
                </div>
                {reportDownloadError && (
                    <div className="analysis-error-banner">{reportDownloadError}</div>
                )}

                <section className="analysis-summary-grid" aria-label="Analysis summary">
                    <div className="metric-card analysis-summary-card mcard-indigo">
                        <div className="mcard-icon-row">
                            <div className="mcard-icon"><FaChartPie aria-hidden="true" /></div>
                            <span className="mcard-tag">Score</span>
                        </div>
                        <div className="metric-value">{formatScore(overallRiskScore)}</div>
                        <div className="metric-label">Overall Score</div>
                        <div className="mcard-bar" />
                    </div>
                    <div className="metric-card analysis-summary-card mcard-violet">
                        <div className="mcard-icon-row">
                            <div className="mcard-icon"><FaFileAlt aria-hidden="true" /></div>
                            <span className="mcard-tag">Files</span>
                        </div>
                        <div className="metric-value">{riskCounts.total}</div>
                        <div className="metric-label">Files Analyzed</div>
                        <div className="mcard-bar" />
                    </div>
                    <div className="metric-card analysis-summary-card mcard-amber">
                        <div className="mcard-icon-row">
                            <div className="mcard-icon"><FaExclamationTriangle aria-hidden="true" /></div>
                            <span className="mcard-tag">Outliers</span>
                        </div>
                        <div className="metric-value">{summary?.outlier_count ?? 0}</div>
                        <div className="metric-label">Outliers</div>
                        <div className="mcard-bar" />
                    </div>
                    <div className="metric-card analysis-summary-card mcard-sky">
                        <div className="mcard-icon-row">
                            <div className="mcard-icon"><FaClock aria-hidden="true" /></div>
                            <span className="mcard-tag">Status</span>
                        </div>
                        <div className="metric-value">{isRunning ? 'Running' : analysisData ? 'Ready' : 'Waiting'}</div>
                        <div className="metric-label">Status</div>
                        <div className="mcard-bar" />
                    </div>
                </section>

                <section className="analysis-dashboard-grid">
                    <div className="content-card analysis-distribution-card">
                        <div className="analysis-section-header">
                            <div>
                                <h3>Risk Distribution</h3>
                                <p className="light-text">Files grouped by fuzzy risk level.</p>
                            </div>
                        </div>
                        <div className="analysis-distribution-list">
                            {riskDistribution.map(({ level, count, percent }) => (
                                <div className="analysis-distribution-row" key={level}>
                                    <div className="analysis-distribution-label">
                                        <span className={`analysis-dot ${toRiskClass(level)}`} />
                                        <span>{formatRiskLabel(level)}</span>
                                    </div>
                                    <div className="analysis-distribution-track" aria-hidden="true">
                                        <span className={`analysis-distribution-fill ${toRiskClass(level)}`} style={{ width: `${percent}%` }} />
                                    </div>
                                    <strong>{count}</strong>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="content-card analysis-top-files-card">
                        <div className="analysis-section-header">
                            <div>
                                <h3>Highest Risk Files</h3>
                                <p className="light-text">Top files to review first.</p>
                            </div>
                        </div>
                        {topRiskFiles.length === 0 ? (
                            <p className="light-text">No file risk data available yet.</p>
                        ) : (
                            <div className="analysis-top-files-list">
                                {topRiskFiles.map((file) => {
                                    const fileName = file.file_path.split('/').pop() ?? file.file_path;
                                    const dirPath = file.file_path.includes('/')
                                        ? file.file_path.substring(0, file.file_path.lastIndexOf('/'))
                                        : '';
                                    return (
                                        <div className={`analysis-top-file-item ${toRiskClass(file.risk_level)}`} key={file.file_path}>
                                            <div className="analysis-top-file-main">
                                                <div>
                                                    <strong>{fileName}</strong>
                                                    {dirPath && <span>{dirPath}</span>}
                                                </div>
                                            </div>
                                            <div className="analysis-top-file-score">
                                                <span className={`analysis-risk-chip ${toRiskClass(file.risk_level)}`}>
                                                    {formatRiskLabel(file.risk_level)}
                                                </span>
                                                <strong className={`analysis-score-pill ${toRiskClass(file.risk_level)}`}>
                                                    {formatScore(file.risk_score)}
                                                </strong>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </section>

                <div className="content-card analysis-results-card">
                     <div className="analysis-results-header">
                         <div>
                             <h3>File Risk Results</h3>
                             <p className="light-text">Prioritized file-level risk scores, explanations, and review actions.</p>
                         </div>
                         <div className="analysis-actions">
                            <input
                                className="metrics-search-input analysis-search-input"
                                type="search"
                                value={searchQuery}
                                onChange={(event) => setSearchQuery(event.target.value)}
                                placeholder="Search files"
                                disabled={viewMode !== 'list'}
                                aria-label="Search analysis files"
                            />
                            <ExcelExportButton
                                buildExport={buildRiskAnalysisExport}
                                disabled={fileResults.length === 0}
                                title="Export metrics, ML predictions, SCA issue counts, and risk analysis"
                                toastFileName={`${project?.name || project?.repo_full_name || 'Project'} - Risk Analysis.xlsx`}
                            />
                            <div className="analysis-view-toggle" aria-label="Analysis result view">
                            <button
                                className={`btn-outline-sm${viewMode === 'tree' ? ' active-filter' : ''}`}
                                onClick={() => setViewMode('tree')}
                            >
                                <FaSitemap aria-hidden="true" />
                                <span>Directory</span>
                            </button>
                            <button
                                className={`btn-outline-sm${viewMode === 'list' ? ' active-filter' : ''}`}
                                onClick={() => setViewMode('list')}
                            >
                                <FaListUl aria-hidden="true" />
                                <span>Files</span>
                            </button>
                            </div>
                         </div>
                     </div>
                     {runError && (
                        <div className="analysis-error-banner">
                            {runError}
                        </div>
                     )}
                     {fileResults.length === 0 ? (
                        <div className="analysis-empty-results">
                            <FaFileAlt aria-hidden="true" />
                            <h4>No analysis results yet</h4>
                            <p className="light-text">Run the assessment to populate file-level risk results.</p>
                        </div>
                     ) : (
                        <div className="analysis-table-shell">
                            <div className="analysis-table-horizontal">
                                <div className="analysis-table-header-row">
                                    <span>
                                        {viewMode === 'list' ? (
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('file_path')}>
                                                File <span><SortIcon col="file_path" /></span>
                                            </button>
                                        ) : 'File'}
                                    </span>
                                    <span>
                                        {viewMode === 'list' ? (
                                            <button type="button" className="analysis-sort-header" onClick={() => handleSort('risk_level')}>
                                                Risk Level <span><SortIcon col="risk_level" /></span>
                                            </button>
                                        ) : 'Risk Level'}
                                    </span>
                                    <span>Explanation</span>
                                    <span aria-label="Row actions"></span>
                                </div>
                                <div className="analysis-table-body-scroll">
                                    <table className="analysis-table">
                                        <colgroup>
                                            <col className="analysis-col-asset" />
                                            <col className="analysis-col-level" />
                                            <col className="analysis-col-explanation" />
                                            <col className="analysis-col-action" />
                                        </colgroup>
                                        <tbody>
                                            {viewMode === 'tree'
                                                ? tree.map((node) => renderNodeRow(node))
                                                : sortedAnalysisFiles.map((file) => {
                                                    const fileName = file.file_path.split('/').pop() ?? file.file_path;
                                                    const dirPath = file.file_path.includes('/')
                                                        ? file.file_path.substring(0, file.file_path.lastIndexOf('/'))
                                                        : '';
                                                    const explanation = formatExplanation(file);
                                                    return (
                                                        <tr key={file.file_path} className="analysis-asset-row">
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
                                                            <td data-label="Risk Level">
                                                                <span className={`analysis-badge ${toRiskClass(file.risk_level)}`}>
                                                                    {formatRiskLabel(file.risk_level)}
                                                                </span>
                                                            </td>
                                                            <td data-label="Explanation" className="analysis-explanation">
                                                                <span className={`analysis-explanation-content ${isEmptyDisplayValue(explanation) ? 'empty' : ''}`}>{explanation}</span>
                                                            </td>
                                                            <td data-label="Action">
                                                                <button
                                                                    className="btn-action ml-details-btn"
                                                                    onClick={() => { void navigate(`/project/${id}/analysis/${encodeURIComponent(file.file_path)}`); }}
                                                                >
                                                                    View Details
                                                                </button>
                                                            </td>
                                                        </tr>
                                                    );
                                                })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        </div>
                     )}
                 </div>
        </>
    );
}

export default AnalysisResult;
