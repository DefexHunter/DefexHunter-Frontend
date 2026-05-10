import { useState } from 'react';
import Sidebar from '../../components/layout/Sidebar';
import { analyzeRequirements } from '../../services/requirementsAnalysisService';
import type { RequirementsAnalysisIssue, RequirementsAnalysisReport } from '../../types';
import './Project.css';

const MAX_FILE_SIZE_MB = 25;
const SUPPORTED_EXTENSIONS = ['pdf', 'docx', 'xlsx', 'csv'];

const severityClassMap: Record<string, string> = {
    critical: 'critical',
    high: 'critical',
    medium: 'warning',
    low: 'info',
};

const getSeverityBadgeClass = (severity?: string): string => {
    if (!severity) return 'info';
    const key = severity.toLowerCase();
    return severityClassMap[key] ?? 'info';
};

function TextualAnalyzer() {
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [result, setResult] = useState<RequirementsAnalysisReport | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [showRequirements, setShowRequirements] = useState(false);


    const handleFileChange = (file: File | null): void => {
        setSubmitError(null);
        setResult(null);
        setSelectedFile(file);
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
            const response = await analyzeRequirements(selectedFile);
            setResult(response);
        } catch (err: unknown) {
            setResult(null);
            setSubmitError(err instanceof Error ? err.message : 'Analysis request failed.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleReset = (): void => {
        setSelectedFile(null);
        setResult(null);
        setSubmitError(null);
    };

    const renderIssueDetail = (issue: RequirementsAnalysisIssue): string => {
        if (issue.requirement_id_a || issue.requirement_id_b) {
            return `${issue.requirement_id_a ?? '—'} / ${issue.requirement_id_b ?? '—'}`;
        }
        return issue.requirement_id ?? '—';
    };

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                {/* Header */}
                <div className="project-breadcrumb-row">
                    <div className="breadcrumb-box">
                        <div className="repo-icon"></div>
                        <div>
                            <h2 className="breadcrumb-title">Requirements Quality Analyzer</h2>
                            <p className="breadcrumb-repo">Detect ambiguity, incompleteness, and inconsistency in requirements documents</p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button className="btn-outline-sm" onClick={handleReset}>New Analysis</button>
                    </div>
                </div>

                {/* Upload Zone */}
                <div className="content-card text-center" style={{ padding: '2.5rem' }}>
                    <div className="upload-icon-circle">🟦</div>
                    <h3>Upload Requirements Document</h3>
                    <p className="light-text">PDF, DOCX, XLSX, or CSV • Max {MAX_FILE_SIZE_MB} MB</p>
                    <div style={{ display: 'flex', justifyContent: 'center', gap: '0.75rem', flexWrap: 'wrap', marginTop: '1rem' }}>
                        <label className="btn-outline-sm" style={{ cursor: 'pointer' }}>
                            Browse Files
                            <input
                                type="file"
                                accept=".pdf,.docx,.xlsx,.csv"
                                style={{ display: 'none' }}
                                onChange={(e) => {
                                    const file = e.target.files?.[0] ?? null;
                                    handleFileChange(file);
                                    e.currentTarget.value = '';
                                }}
                            />
                        </label>
                        <button className="btn-primary-sm" onClick={() => { void handleAnalyze(); }} disabled={isSubmitting}>
                            {isSubmitting ? 'Analyzing...' : 'Run Analysis'}
                        </button>
                    </div>
                    <p className="tiny-text" style={{ marginTop: '0.75rem' }}>
                        {selectedFile ? `Selected: ${selectedFile.name}` : 'No file selected'}
                    </p>
                    {submitError && (
                        <p className="light-text" style={{ color: '#ef4444', marginTop: '0.75rem' }}>{submitError}</p>
                    )}
                </div>


                {/* Issues List */}
                {result && (
                    <div className="content-card">
                        <div className="card-header-flex">
                            <h3>Detected Issues</h3>
                            <span className="light-text">{result?.file_name ?? 'No analysis yet'}</span>
                        </div>

                        {(result.issues ?? []).length === 0 && (
                            <p className="light-text">No issues detected for this document.</p>
                        )}

                        {(result.issues ?? []).length > 0 && (
                            <div style={{ overflowX: 'auto' }}>
                                <table className="projects-table">
                                    <thead>
                                        <tr>
                                            <th>Type</th>
                                            <th>Requirement</th>
                                            <th>Severity</th>
                                            <th>Flagged Phrase</th>
                                            <th>Explanation</th>
                                            <th>Suggested Rewrite</th>
                                            <th>Quality Attribute</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {result.issues.map((issue: RequirementsAnalysisIssue, index: number) => (
                                            <tr key={`${issue.type}-${index}`}>
                                                <td>{issue.type}</td>
                                                <td>{renderIssueDetail(issue)}</td>
                                                <td>
                                                    <span className={`priority-badge ${getSeverityBadgeClass(issue.severity)}`}>
                                                        {issue.severity ?? '—'}
                                                    </span>
                                                </td>
                                                <td>{issue.flagged_phrase ?? issue.phrase_a ?? issue.phrase_b ?? '—'}</td>
                                                <td>{issue.explanation ?? issue.reason ?? '—'}</td>
                                                <td>{issue.suggested_rewrite ?? '—'}</td>
                                                <td>{issue.impacted_quality_attribute ?? '—'}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}

                {result && (
                    <div className="content-card">
                        <div className="card-header-flex">
                            <h3>Extracted Requirements</h3>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                                <span className="light-text">{result.requirements?.length ?? 0} total</span>
                                <button
                                    type="button"
                                    className="btn-outline-sm"
                                    onClick={() => setShowRequirements((prev) => !prev)}
                                >
                                    {showRequirements ? 'Hide' : 'Show'} {showRequirements ? '▲' : '▼'}
                                </button>
                            </div>
                        </div>
                        {showRequirements && (result.requirements ?? []).length === 0 && (
                            <p className="light-text" style={{ marginTop: '0.75rem' }}>No requirements extracted.</p>
                        )}
                        {showRequirements && (result.requirements ?? []).length > 0 && (
                            <div style={{ marginTop: '0.75rem' }}>
                                <table className="projects-table">
                                    <thead>
                                        <tr>
                                            <th>ID</th>
                                            <th>Text</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {result.requirements.map((req) => (
                                            <tr key={req.id}>
                                                <td>{req.id}</td>
                                                <td>{req.text}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </div>
                )}
            </main>
        </div>
    );
}

export default TextualAnalyzer;
