import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { FaCheckCircle, FaExclamationTriangle, FaFileAlt, FaFilter, FaSearch, FaUpload } from 'react-icons/fa';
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
import { validateDocumentSignature } from '../../utils/fileSignatureValidator';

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
        };

        issues.forEach((issue) => {
            counts[getSeverityBadgeClass(issue.severity)] += 1;
        });

        return counts;
    }, [issues]);

    const filteredIssues = useMemo(() => {
        if (activeFilter === 'all') return issues;
        return issues.filter((issue) => getSeverityBadgeClass(issue.severity) === activeFilter);
    }, [activeFilter, issues]);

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
        if (pendingAnalysis === null) return;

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

        // Validate magic bytes/signature
        const isValidSignature = await validateDocumentSignature(selectedFile, ext);
        if (!isValidSignature) {
            setSubmitError(`Invalid file content. The file is not a valid ${ext.toUpperCase()} document.`);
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
                            <p className="breadcrumb-repo">Find unclear, incomplete, conflicting, or hard-to-test requirements before they reach design and development.</p>
                        </div>
                    </div>
                    {result && (
                        <div className="requirements-result-actions">
                            <button
                                className="btn-outline-sm requirements-analyze-another-button"
                                onClick={handleAnalyzeAnotherFile}
                                type="button"
                            >
                                <FaUpload />
                                <span>Analyze another file</span>
                            </button>
                        </div>
                    )}
                </div>

                {!result && (
                    <section className="requirements-premium-hero">
                        <div className="premium-hero-content">
                            <div className="premium-badge">
                                <span className="pulse-dot"></span> AI-Powered Analysis
                            </div>
                            <h2 className="premium-title">
                                Transform your <span className="gradient-text">Requirements</span> into flawless specifications
                            </h2>
                            <p className="premium-subtitle">
                                Detect ambiguities, resolve conflicts, and ensure your SRS, backlog, or spreadsheet is crystal clear before development begins.
                            </p>
                            <div className="premium-chips">
                                {SUPPORTED_EXTENSIONS.map((ext) => (
                                    <div className="premium-chip" key={ext}>
                                        <FaFileAlt className="chip-icon" /> .{ext}
                                    </div>
                                ))}
                                <div className="premium-chip outline">
                                    Max {MAX_FILE_SIZE_MB} MB
                                </div>
                            </div>
                        </div>

                        <div className="premium-upload-section">
                            <label
                                className={`premium-dropzone ${isDragging ? 'dragging' : ''} ${selectedFile ? 'has-file' : ''}`}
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
                                
                                <div className="dropzone-content">
                                    <div className="dropzone-icon-wrapper">
                                        <FaUpload className="dropzone-icon" />
                                        <div className="dropzone-rings"></div>
                                    </div>
                                    <h4 className="dropzone-title">
                                        {selectedFile ? selectedFile.name : 'Drag & drop your document'}
                                    </h4>
                                    <p className="dropzone-desc">
                                        {selectedFile 
                                            ? `${selectedFileExtension} • ${formatBytes(selectedFile.size)}` 
                                            : 'or click to browse from your computer'}
                                    </p>
                                </div>
                            </label>

                            <div className="premium-actions">
                                <button 
                                    className={`premium-btn-primary ${isSubmitting ? 'loading' : ''}`} 
                                    onClick={() => { void handleAnalyze(); }} 
                                    disabled={!canAnalyze} 
                                    type="button"
                                >
                                    {isSubmitting ? <span className="btn-spinner" /> : <FaSearch className="btn-icon" />}
                                    <span>{isSubmitting ? 'Analyzing document...' : 'Start Full Analysis'}</span>
                                </button>
                                {selectedFile && (
                                    <button 
                                        className="premium-btn-secondary" 
                                        onClick={() => handleFileChange(null)} 
                                        disabled={isSubmitting} 
                                        type="button"
                                    >
                                        Clear File
                                    </button>
                                )}
                            </div>

                            {submitError && (
                                <div className="premium-error-alert" role="alert">
                                    <FaExclamationTriangle />
                                    <span>{submitError}</span>
                                </div>
                            )}
                        </div>
                    </section>
                )}

                {result && (
                    <section className="content-card requirements-extracted-card">
                        <div className="card-header-flex requirements-card-header">
                            <div>
                                <span className="repository-eyebrow">Traceability</span>
                                <h3>Parsed Requirement Statements</h3>
                                <p className="light-text">Use this section to confirm the analyzer reviewed the right requirement statements from the uploaded file.</p>
                            </div>
                            <div className="requirements-extracted-actions">
                                <span className="score-badge">{requirements.length} total</span>
                                <button
                                    type="button"
                                    className={`btn-outline-sm requirements-expand-button ${showRequirements ? 'expanded' : 'collapsed'}`}
                                    onClick={() => setShowRequirements((prev) => !prev)}
                                    aria-expanded={showRequirements}
                                >
                                    {showRequirements ? 'Hide' : 'Show'} {showRequirements ? '▲' : '▼'}
                                </button>
                            </div>
                        </div>

                        <div className={`requirements-expand-panel ${showRequirements ? 'expanded' : 'collapsed'}`}>
                            <div className="requirements-expand-inner">
                                {requirements.length === 0 && (
                                    <div className="requirements-empty-state">
                                        <FaFileAlt />
                                        <h4>No requirement statements parsed</h4>
                                        <p>The service returned a report, but it could not identify individual requirement statements in the document.</p>
                                    </div>
                                )}

                                {requirements.length > 0 && (
                                    <div className="requirements-list">
                                        {requirements.map((req) => (
                                            <article className="requirements-list-item" key={req.id}>
                                                <span>{req.id}</span>
                                                <p>{req.text}</p>
                                            </article>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </section>
                )}

                {result && (
                    <section className="content-card requirements-issues-card">
                        <div className="card-header-flex requirements-card-header">
                            <div>
                                <span className="repository-eyebrow">Review queue</span>
                                <h3>Issues To Triage</h3>
                                <p className="light-text">Prioritize high-severity findings first. Each item links the affected requirement to the reason it was flagged and the safest rewrite available.</p>
                            </div>
                            <div className="requirements-filter-group" aria-label="Filter issues by severity">
                                {FILTER_OPTIONS.filter((filter) => filter === 'all' || issueStats[filter] > 0).map((filter) => (
                                        <button
                                            className={`requirements-filter-button ${filter} ${activeFilter === filter ? 'active' : ''}`}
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
                                <p>The analyzer did not find ambiguity, incompleteness, inconsistency, or quality-attribute risks in this document.</p>
                            </div>
                        )}

                        {issues.length > 0 && filteredIssues.length === 0 && (
                            <div className="requirements-empty-state">
                                <FaFilter />
                                <h4>No issues in this filter</h4>
                                <p>This severity level has no findings. Choose another filter or return to all issues.</p>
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

            </main>
        </div>
    );
}

export default TextualAnalyzer;
