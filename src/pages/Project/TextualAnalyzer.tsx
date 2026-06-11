import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { FaCheckCircle, FaClipboardCheck, FaExclamationTriangle, FaFileAlt, FaFilter, FaLightbulb, FaSearch, FaUpload } from 'react-icons/fa';
import Sidebar from '../../components/layout/Sidebar';
import { analyzeRequirements } from '../../services/requirementsAnalysisService';
import type { RequirementsAnalysisIssue, RequirementsAnalysisReport } from '../../types';
import {
    clearRequirementsAnalyzerCache,
    getCachedRequirementsFile,
    getRequirementsAnalysisPromise,
    isRequirementsAnalysisRunning,
    readRequirementsAnalyzerCache,
    REQUIREMENTS_ANALYZER_FILTERS,
    setCachedRequirementsFile,
    startRequirementsAnalysis,
    writeRequirementsAnalyzerCache,
    type RequirementsAnalyzerFilter,
} from '../../utils/requirementsAnalyzerCache';
import './Project.css';

const MAX_FILE_SIZE_MB = 25;
const SUPPORTED_EXTENSIONS = ['pdf', 'docx', 'xlsx', 'csv'];
const FILTER_OPTIONS = REQUIREMENTS_ANALYZER_FILTERS;

type SeverityFilter = RequirementsAnalyzerFilter;

type IssueSeverity = Exclude<SeverityFilter, 'all'>;

const severityClassMap: Record<string, IssueSeverity> = {
    critical: 'critical',
    high: 'critical',
    medium: 'warning',
    low: 'info',
};

const getSeverityBadgeClass = (severity?: string): IssueSeverity => {
    if (!severity) return 'info';
    const key = severity.toLowerCase();
    return severityClassMap[key] ?? 'info';
};

const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 KB';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1) return `${mb.toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

const getIssueTypeLabel = (type?: string): string => {
    if (!type) return 'Issue';
    return type
        .replace(/[_-]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/\b\w/g, (char) => char.toUpperCase());
};

function TextualAnalyzer() {
    const initialCache = useMemo(() => readRequirementsAnalyzerCache(), []);
    const [selectedFile, setSelectedFile] = useState<File | null>(() => getCachedRequirementsFile());
    const [result, setResult] = useState<RequirementsAnalysisReport | null>(() => initialCache?.result ?? null);
    const [isSubmitting, setIsSubmitting] = useState(() => isRequirementsAnalysisRunning());
    const [submitError, setSubmitError] = useState<string | null>(() => initialCache?.submitError ?? null);
    const [showRequirements, setShowRequirements] = useState(() => initialCache?.showRequirements ?? false);
    const [activeFilter, setActiveFilter] = useState<SeverityFilter>(() => initialCache?.activeFilter ?? 'all');
    const [isDragging, setIsDragging] = useState(false);

    const issues = useMemo(() => result?.issues ?? [], [result?.issues]);
    const requirements = useMemo(() => result?.requirements ?? [], [result?.requirements]);

    const issueStats = useMemo(() => {
        const counts = {
            all: issues.length,
            critical: 0,
            warning: 0,
            info: 0,
            suggestedRewrites: 0,
        };

        issues.forEach((issue) => {
            counts[getSeverityBadgeClass(issue.severity)] += 1;
            if (issue.suggested_rewrite) counts.suggestedRewrites += 1;
        });

        return counts;
    }, [issues]);

    const filteredIssues = useMemo(() => {
        if (activeFilter === 'all') return issues;
        return issues.filter((issue) => getSeverityBadgeClass(issue.severity) === activeFilter);
    }, [activeFilter, issues]);

    const dominantIssueTypes = useMemo(() => {
        const counts = new Map<string, number>();
        issues.forEach((issue) => {
            const label = getIssueTypeLabel(issue.type);
            counts.set(label, (counts.get(label) ?? 0) + 1);
        });

        return Array.from(counts.entries())
            .sort(([, countA], [, countB]) => countB - countA)
            .slice(0, 3);
    }, [issues]);

    const selectedFileExtension = selectedFile?.name.split('.').pop()?.toUpperCase() ?? null;

    useEffect(() => {
        setCachedRequirementsFile(selectedFile);
        writeRequirementsAnalyzerCache({
            result,
            showRequirements,
            activeFilter,
            submitError,
        });
    }, [activeFilter, result, selectedFile, showRequirements, submitError]);

    useEffect(() => {
        const pendingAnalysis = getRequirementsAnalysisPromise();
        if (!pendingAnalysis) return;

        let isActive = true;
        setIsSubmitting(true);
        setSubmitError(null);

        pendingAnalysis
            .then((response) => {
                if (!isActive) return;
                setResult(response);
                setActiveFilter('all');
                setSubmitError(null);
            })
            .catch((err: unknown) => {
                if (!isActive) return;
                setResult(null);
                setSubmitError(err instanceof Error ? err.message : 'Analysis request failed.');
            })
            .finally(() => {
                if (isActive) setIsSubmitting(false);
            });

        return () => {
            isActive = false;
        };
    }, []);

    const handleFileChange = (file: File | null): void => {
        clearRequirementsAnalyzerCache();
        setSubmitError(null);
        setResult(null);
        setActiveFilter('all');
        setShowRequirements(false);
        setSelectedFile(file);
    };

    const handleAnalyzeAnotherFile = (): void => {
        clearRequirementsAnalyzerCache();
        setSelectedFile(null);
        setResult(null);
        setIsSubmitting(false);
        setSubmitError(null);
        setShowRequirements(false);
        setActiveFilter('all');
        setIsDragging(false);
    };

    const handleAnalyze = async (): Promise<void> => {
        if (!selectedFile) {
            setSubmitError('Please upload a requirements document first.');
            return;
        }

        const ext = selectedFile.name.split('.').pop()?.toLowerCase() ?? '';
        if (!SUPPORTED_EXTENSIONS.includes(ext)) {
            setSubmitError(`Unsupported file type. Supported: ${SUPPORTED_EXTENSIONS.join(', ')}`);
            return;
        }

        const maxBytes = MAX_FILE_SIZE_MB * 1024 * 1024;
        if (selectedFile.size > maxBytes) {
            setSubmitError(`File size must be under ${MAX_FILE_SIZE_MB} MB.`);
            return;
        }

        setIsSubmitting(true);
        setSubmitError(null);

        try {
            const response = await startRequirementsAnalysis(selectedFile, analyzeRequirements);
            setResult(response);
            setActiveFilter('all');
            setSubmitError(null);
        } catch (err: unknown) {
            setResult(null);
            setSubmitError(err instanceof Error ? err.message : 'Analysis request failed.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDrop = (event: DragEvent<HTMLLabelElement>): void => {
        event.preventDefault();
        setIsDragging(false);
        handleFileChange(event.dataTransfer.files?.[0] ?? null);
    };

    const renderIssueDetail = (issue: RequirementsAnalysisIssue): string => {
        if (issue.requirement_id_a || issue.requirement_id_b) {
            return `${issue.requirement_id_a ?? '—'} / ${issue.requirement_id_b ?? '—'}`;
        }
        return issue.requirement_id ?? '—';
    };

    const renderIssuePhrase = (issue: RequirementsAnalysisIssue): string => {
        return issue.flagged_phrase ?? issue.phrase_a ?? issue.phrase_b ?? '—';
    };

    const canAnalyze = Boolean(selectedFile) && !isSubmitting;

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main requirements-validator-page">
                <div className="project-breadcrumb-row requirements-header">
                    <div className="breadcrumb-box">
                        <div className="repo-icon requirements-header-icon">REQ</div>
                        <div className="breadcrumb-main">
                            <span className="repository-eyebrow">Requirements validator</span>
                            <h2 className="breadcrumb-title">Requirements Quality Analyzer</h2>
                            <p className="breadcrumb-repo">Detect ambiguity, incompleteness, and inconsistency before requirements reach implementation.</p>
                        </div>
                    </div>
                    {result && (
                        <div className="header-controls">
                            <button
                                className="btn-primary-sm requirements-icon-button"
                                onClick={handleAnalyzeAnotherFile}
                                type="button"
                            >
                                <FaUpload />
                                <span>Analyze Another File</span>
                            </button>
                        </div>
                    )}
                </div>

                {!result && (
                    <section className="content-card requirements-hero-card">
                        <div className="requirements-hero-copy">
                            <span className="repository-eyebrow">Document intake</span>
                            <h3>Validate the language your team will build from.</h3>
                            <p className="light-text">Upload an SRS, backlog export, or spreadsheet. The validator highlights weak wording, missing detail, conflicting statements, and rewrite suggestions.</p>
                            <div className="requirements-support-chips" aria-label="Supported file formats">
                                {SUPPORTED_EXTENSIONS.map((extension) => (
                                    <span className="repository-chip" key={extension}>.{extension}</span>
                                ))}
                                <span className="repository-chip mono">Max {MAX_FILE_SIZE_MB} MB</span>
                            </div>
                        </div>

                        <label
                            className={`requirements-dropzone ${isDragging ? 'dragging' : ''} ${selectedFile ? 'has-file' : ''}`}
                            onDragOver={(event) => {
                                event.preventDefault();
                                setIsDragging(true);
                            }}
                            onDragLeave={() => setIsDragging(false)}
                            onDrop={handleDrop}
                        >
                            <input
                                type="file"
                                accept=".pdf,.docx,.xlsx,.csv"
                                onChange={(event) => {
                                    const file = event.target.files?.[0] ?? null;
                                    handleFileChange(file);
                                    event.currentTarget.value = '';
                                }}
                            />
                            <span className="requirements-upload-icon"><FaUpload /></span>
                            <strong>{selectedFile ? selectedFile.name : 'Drop a document here'}</strong>
                            <span>{selectedFile ? `${selectedFileExtension} • ${formatBytes(selectedFile.size)}` : 'or browse files from your device'}</span>
                        </label>

                        <div className="requirements-hero-actions">
                            <button className="btn-primary-sm requirements-run-button" onClick={() => { void handleAnalyze(); }} disabled={!canAnalyze} type="button">
                                {isSubmitting ? <span className="requirements-spinner" aria-hidden="true" /> : <FaSearch />}
                                <span>{isSubmitting ? 'Analyzing...' : 'Run Validation'}</span>
                            </button>
                            {selectedFile && (
                                <button className="btn-outline-sm" onClick={() => handleFileChange(null)} disabled={isSubmitting} type="button">
                                    Remove File
                                </button>
                            )}
                        </div>

                        {submitError && (
                            <div className="requirements-alert" role="alert">
                                <FaExclamationTriangle />
                                <span>{submitError}</span>
                            </div>
                        )}
                    </section>
                )}

                {result && (
                    <section className="requirements-summary-grid" aria-label="Requirements validation summary">
                        <article className="metric-card requirements-summary-card">
                            <div className="requirements-summary-icon critical"><FaExclamationTriangle /></div>
                            <div className="metric-value">{issueStats.all}</div>
                            <div className="metric-label">Detected issues</div>
                            <span className="metric-trend neutral">{result.file_name}</span>
                        </article>
                        <article className="metric-card requirements-summary-card">
                            <div className="requirements-summary-icon warning"><FaFilter /></div>
                            <div className="metric-value">{issueStats.critical}</div>
                            <div className="metric-label">Critical or high</div>
                            <span className={issueStats.critical > 0 ? 'metric-trend negative' : 'metric-trend positive'}>
                                {issueStats.critical > 0 ? 'Needs immediate review' : 'No high-risk blockers'}
                            </span>
                        </article>
                        <article className="metric-card requirements-summary-card">
                            <div className="requirements-summary-icon info"><FaLightbulb /></div>
                            <div className="metric-value">{issueStats.suggestedRewrites}</div>
                            <div className="metric-label">Rewrite suggestions</div>
                            <span className="metric-trend neutral">Ready for analyst review</span>
                        </article>
                        <article className="metric-card requirements-summary-card">
                            <div className="requirements-summary-icon success"><FaClipboardCheck /></div>
                            <div className="metric-value">{requirements.length}</div>
                            <div className="metric-label">Requirements parsed</div>
                            <span className="metric-trend neutral">Extracted from source document</span>
                        </article>
                    </section>
                )}

                {result && dominantIssueTypes.length > 0 && (
                    <section className="content-card requirements-insight-strip">
                        <div>
                            <span className="repository-eyebrow">Main quality signals</span>
                            <h3>Most common issue types</h3>
                        </div>
                        <div className="requirements-type-pills">
                            {dominantIssueTypes.map(([label, count]) => (
                                <span className="requirements-type-pill" key={label}>{label} <strong>{count}</strong></span>
                            ))}
                        </div>
                    </section>
                )}

                {result && (
                    <section className="content-card requirements-issues-card">
                        <div className="card-header-flex requirements-card-header">
                            <div>
                                <span className="repository-eyebrow">Review queue</span>
                                <h3>Detected Issues</h3>
                                <p className="light-text">Filter by severity, then review the affected requirement, explanation, and suggested rewrite.</p>
                            </div>
                            <div className="requirements-filter-group" aria-label="Filter issues by severity">
                                {FILTER_OPTIONS.map((filter) => (
                                    <button
                                        className={`requirements-filter-button ${activeFilter === filter ? 'active' : ''}`}
                                        key={filter}
                                        onClick={() => setActiveFilter(filter)}
                                        type="button"
                                    >
                                        <span>{filter === 'all' ? 'All' : filter}</span>
                                        <strong>{issueStats[filter]}</strong>
                                    </button>
                                ))}
                            </div>
                        </div>

                        {issues.length === 0 && (
                            <div className="requirements-empty-state success">
                                <FaCheckCircle />
                                <h4>No issues detected</h4>
                                <p>The uploaded document did not return ambiguity, incompleteness, or inconsistency findings.</p>
                            </div>
                        )}

                        {issues.length > 0 && filteredIssues.length === 0 && (
                            <div className="requirements-empty-state">
                                <FaFilter />
                                <h4>No issues in this filter</h4>
                                <p>Try another severity level or return to all issues.</p>
                            </div>
                        )}

                        {filteredIssues.length > 0 && (
                            <div className="requirements-issue-list">
                                {filteredIssues.map((issue: RequirementsAnalysisIssue, index: number) => {
                                    const severityClass = getSeverityBadgeClass(issue.severity);

                                    return (
                                        <article className={`requirements-issue-card ${severityClass}`} key={`${issue.type}-${index}`}>
                                            <div className="requirements-issue-topline">
                                                <div>
                                                    <span className="requirements-issue-index">Issue {index + 1}</span>
                                                    <h4>{getIssueTypeLabel(issue.type)}</h4>
                                                </div>
                                                <span className={`priority-badge ${severityClass}`}>{issue.severity ?? severityClass}</span>
                                            </div>

                                            <div className="requirements-issue-grid">
                                                <div className="requirements-field compact">
                                                    <span>Requirement</span>
                                                    <strong>{renderIssueDetail(issue)}</strong>
                                                </div>
                                                <div className="requirements-field compact">
                                                    <span>Quality attribute</span>
                                                    <strong>{issue.impacted_quality_attribute ?? '—'}</strong>
                                                </div>
                                                <div className="requirements-field">
                                                    <span>Flagged phrase</span>
                                                    <p>{renderIssuePhrase(issue)}</p>
                                                </div>
                                                <div className="requirements-field">
                                                    <span>Explanation</span>
                                                    <p>{issue.explanation ?? issue.reason ?? '—'}</p>
                                                </div>
                                            </div>

                                            <div className="requirements-rewrite-box">
                                                <span>Suggested rewrite</span>
                                                <p>{issue.suggested_rewrite ?? 'No rewrite suggestion returned for this issue.'}</p>
                                            </div>
                                        </article>
                                    );
                                })}
                            </div>
                        )}
                    </section>
                )}

                {result && (
                    <section className="content-card requirements-extracted-card">
                        <div className="card-header-flex requirements-card-header">
                            <div>
                                <span className="repository-eyebrow">Traceability</span>
                                <h3>Extracted Requirements</h3>
                                <p className="light-text">Use this list to verify that the analyzer parsed the intended requirement statements.</p>
                            </div>
                            <div className="requirements-extracted-actions">
                                <span className="score-badge">{requirements.length} total</span>
                                <button
                                    type="button"
                                    className="btn-outline-sm"
                                    onClick={() => setShowRequirements((prev) => !prev)}
                                >
                                    {showRequirements ? 'Hide' : 'Show'} {showRequirements ? '▲' : '▼'}
                                </button>
                            </div>
                        </div>

                        {showRequirements && requirements.length === 0 && (
                            <div className="requirements-empty-state">
                                <FaFileAlt />
                                <h4>No requirements extracted</h4>
                                <p>The service returned a report, but no requirement statements were parsed.</p>
                            </div>
                        )}

                        {showRequirements && requirements.length > 0 && (
                            <div className="requirements-list">
                                {requirements.map((req) => (
                                    <article className="requirements-list-item" key={req.id}>
                                        <span>{req.id}</span>
                                        <p>{req.text}</p>
                                    </article>
                                ))}
                            </div>
                        )}
                    </section>
                )}
            </main>
        </div>
    );
}

export default TextualAnalyzer;
