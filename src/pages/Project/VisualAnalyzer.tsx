import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { FaCheckCircle, FaExclamationTriangle, FaFileAlt, FaInfoCircle, FaPen, FaPlay, FaPlus, FaUpload } from 'react-icons/fa';
import Sidebar from '../../components/layout/Sidebar';
import {
    validateDiagram,
} from '../../services/diagramValidationService';
import type {
    DiagramValidationResponse,
    DiagramValidationSummary,
    DiagramViolation,
} from '../../types';
import {
    clearDiagramValidatorCache,
    getDiagramValidationPromise,
    isDiagramValidationRunning,
    readDiagramValidatorCache,
    startDiagramValidation,
    writeDiagramValidatorCache,
} from '../../utils/diagramValidatorCache';
import './Project.css';

const MIN_CONTENT_LENGTH = 10;
const MAX_CONTENT_LENGTH = 100000;
const DEFAULT_DIAGRAM = `@startuml
class User {
  +id: int
  +name: string
}

class Order {
  +id: int
  +created_at: datetime
}

User --> Order : creates
@enduml`;

function getSeverityClass(severity: string): 'critical' | 'warning' | 'info' {
    const normalized = severity.toLowerCase();
    if (normalized === 'critical' || normalized === 'high' || normalized === 'error') return 'critical';
    if (normalized === 'medium' || normalized === 'warning') return 'warning';
    return 'info';
}

const formControlStyle: CSSProperties = {};
type DiagramValidationPhase = 'idle' | 'failed' | 'success';

function getSummaryCounts(summary?: DiagramValidationSummary | null): { critical: number; warning: number; info: number } | null {
    if (!summary) return null;
    const critical = summary.critical_violations ?? summary.high_violations ?? summary.high;
    const warning = summary.medium_violations ?? summary.medium;
    const info = summary.low_violations ?? summary.low;
    if ([critical, warning, info].every((value) => typeof value !== 'number')) return null;
    return {
        critical: typeof critical === 'number' ? critical : 0,
        warning: typeof warning === 'number' ? warning : 0,
        info: typeof info === 'number' ? info : 0,
    };
}

function parseDiagramErrorPayload(message: string): Partial<DiagramValidationResponse> | null {
    try {
        const parsed = JSON.parse(message) as Partial<DiagramValidationResponse>;
        return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
        return null;
    }
}

function getDiagramFailureMessage(result: DiagramValidationResponse | null, fallback?: string | null): string {
    const parsedFallback = fallback ? parseDiagramErrorPayload(fallback) : null;
    const detectedFormat = result?.detected_format ?? parsedFallback?.detected_format;
    const detectedType = result?.detected_type ?? parsedFallback?.detected_type;
    const rawError = result?.error ?? parsedFallback?.error ?? fallback ?? '';
    const diagramLabel = [detectedFormat, detectedType].filter(Boolean).join(' ');
    const lineMatch = rawError.match(/line\s+(\d+),\s*column\s+(\d+)/i);

    if (lineMatch?.[1] && lineMatch[2]) {
        return `${diagramLabel || 'Diagram'} syntax could not be parsed. Check line ${lineMatch[1]}, column ${lineMatch[2]}.`;
    }

    if (/parse|syntax|unexpected token/i.test(rawError)) {
        return `${diagramLabel || 'Diagram'} syntax could not be parsed. Check the diagram text and try again.`;
    }

    if (/detect/i.test(rawError)) {
        return 'The service could not detect the diagram format or type. Select a supported format and try again.';
    }

    return rawError && !rawError.trim().startsWith('{')
        ? rawError
        : 'The diagram could not be validated. Check the diagram text and try again.';
}

const STATIC_SUPPORTED_INFO = {
    formats: ['plantuml', 'mermaid', 'xmi'],
    types: ['class', 'sequence', 'activity', 'usecase']
};

function VisualAnalyzer() {
    const initialCache = useMemo(() => readDiagramValidatorCache(), []);
    const supportedInfo = STATIC_SUPPORTED_INFO;

    const [diagramName, setDiagramName] = useState(() => initialCache?.diagramName ?? '');
    const [diagramContent, setDiagramContent] = useState(() => initialCache?.diagramContent || DEFAULT_DIAGRAM);

    const [result, setResult] = useState<DiagramValidationResponse | null>(() => initialCache?.result ?? null);
    const [isSubmitting, setIsSubmitting] = useState(() => isDiagramValidationRunning());
    const [validationAttempted, setValidationAttempted] = useState(() => initialCache?.validationAttempted ?? false);
    const [submitError, setSubmitError] = useState<string | null>(() => initialCache?.submitError ?? null);
    const [uploadedFileName, setUploadedFileName] = useState<string | null>(() => initialCache?.uploadedFileName ?? null);

    useEffect(() => {
        writeDiagramValidatorCache({
            diagramName,
            diagramContent,
            uploadedFileName,
            result,
            validationAttempted,
            submitError,
        });
    }, [diagramContent, diagramName, result, submitError, uploadedFileName, validationAttempted]);

    useEffect(() => {
        const pendingValidation = getDiagramValidationPromise();
        if (pendingValidation === null) return;

        let active = true;
        setIsSubmitting(true);
        setValidationAttempted(true);
        setSubmitError(null);

        pendingValidation
            .then((response) => {
                if (!active) return;
                setResult(response);
                setSubmitError(null);
            })
            .catch((err: unknown) => {
                if (!active) return;
                setResult(null);
                setSubmitError(err instanceof Error ? err.message : 'Validation request failed.');
            })
            .finally(() => {
                if (active) setIsSubmitting(false);
            });

        return () => {
            active = false;
        };
    }, []);

    const severityCounts = useMemo(() => {
        const summaryCounts = getSummaryCounts(result?.summary);
        if (summaryCounts) return summaryCounts;

        const counts = { critical: 0, warning: 0, info: 0 };
        (result?.violations ?? []).forEach((violation) => {
            const severityClass = getSeverityClass(violation.severity);
            counts[severityClass] += 1;
        });
        return counts;
    }, [result?.summary, result?.violations]);

    const totalViolations = useMemo(() => {
        const summaryTotal = result?.summary?.total_violations;
        if (typeof summaryTotal === 'number') return summaryTotal;
        const summaryCounts = getSummaryCounts(result?.summary);
        if (summaryCounts) return summaryCounts.critical + summaryCounts.warning + summaryCounts.info;
        return result?.violations?.length ?? 0;
    }, [result?.summary, result?.violations]);

    const canSubmit = diagramContent.trim().length >= MIN_CONTENT_LENGTH && !isSubmitting;
    const hasDetectedDiagram = result?.detection_successful === true;
    const validationPhase: DiagramValidationPhase = hasDetectedDiagram
            ? 'success'
            : result || (validationAttempted && submitError)
                ? 'failed'
                : 'idle';
    const showInitialWorkspace = validationPhase === 'idle' || validationPhase === 'failed';

    const handleFileUpload = (file: File): void => {
        const name = file.name.toLowerCase();
        if (!name.endsWith('.txt')) {
            setSubmitError('Diagram file must be a .txt file.');
            return;
        }

        const reader = new FileReader();
        reader.onload = () => {
            const text = typeof reader.result === 'string' ? reader.result : '';
            setDiagramContent(text);
            setUploadedFileName(file.name);
            const baseName = file.name.replace(/\.txt$/i, '').trim();
            if (baseName) setDiagramName(baseName);
        };
        reader.onerror = () => {
            setSubmitError('Failed to read the uploaded file.');
        };
        reader.readAsText(file);
    };

    const buildDiagramFile = (content: string): File => {
        const safeName = (diagramName.trim() || 'diagram').replace(/\s+/g, '_');
        return new File([content], `${safeName}.txt`, { type: 'text/plain' });
    };

    const handleValidate = async (): Promise<void> => {
        const content = diagramContent.trim();
        if (content.length < MIN_CONTENT_LENGTH) {
            setSubmitError(`Diagram content must be at least ${MIN_CONTENT_LENGTH} characters.`);
            return;
        }
        if (content.length > MAX_CONTENT_LENGTH) {
            setSubmitError(`Diagram content must be at most ${MAX_CONTENT_LENGTH} characters.`);
            return;
        }

        setValidationAttempted(true);
        setIsSubmitting(true);
        setResult(null);
        setSubmitError(null);

        try {
            const response = await startDiagramValidation({
                diagram_file: buildDiagramFile(content),
                diagram_name: diagramName.trim() || undefined,
            }, validateDiagram);
            setResult(response);
            setSubmitError(null);
        } catch (err: unknown) {
            setResult(null);
            setSubmitError(err instanceof Error ? err.message : 'Validation request failed.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const returnToEditor = (): void => {
        setResult(null);
        setSubmitError(null);
        setValidationAttempted(false);
    };

    const startNewDiagram = (): void => {
        clearDiagramValidatorCache();
        setDiagramName('');
        setDiagramContent(DEFAULT_DIAGRAM);
        setUploadedFileName(null);
        returnToEditor();
    };

    return (
        <div className="dashboard-container">
            <Sidebar />
            <main className="dashboard-main">
                <div className="diagram-header project-breadcrumb-row">
                    <div className="breadcrumb-box">
                        <div className="repo-icon diagram-header-icon"><span>UML</span></div>
                        <div className="breadcrumb-main">
                            <h2 className="breadcrumb-title">Diagram Validator</h2>
                            <div className="breadcrumb-meta-row">
                                <span className="repository-link">Analyze diagrams for structural issues and rule violations</span>
                            </div>
                        </div>
                    </div>
                </div>

                {showInitialWorkspace && (
                    <div className="diagram-workspace">
                        <div className="content-card diagram-input-card">
                            <div className="diagram-section-header">
                                <div>
                                    <h3>Validate Diagram</h3>
                                    <p className="light-text">Paste source text or upload a plain text diagram file.</p>
                                </div>
                            </div>

                            <div className="diagram-form">
                                <div className="diagram-form-row">
                                    <input
                                        className="diagram-input"
                                        style={formControlStyle}
                                        placeholder="Diagram name (optional)"
                                        value={diagramName}
                                        onChange={(e) => setDiagramName(e.target.value)}
                                    />

                                    <label className="btn-outline-sm diagram-icon-button diagram-upload-button">
                                        <FaUpload aria-hidden="true" />
                                        <span>Upload .txt</span>
                                        <input
                                            type="file"
                                            accept=".txt,text/plain"
                                            style={{ display: 'none' }}
                                            onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (file) handleFileUpload(file);
                                                e.currentTarget.value = '';
                                            }}
                                        />
                                    </label>
                                </div>
                                <span className="diagram-upload-name">
                                    {uploadedFileName ?? 'No file selected'}
                                </span>

                                <textarea
                                    className="diagram-source-input"
                                    style={formControlStyle}
                                    value={diagramContent}
                                    onChange={(e) => setDiagramContent(e.target.value)}
                                    placeholder="Paste PlantUML/Mermaid/XMI content"
                                />

                                <button
                                    className="btn-primary-sm diagram-run-button"
                                    disabled={!canSubmit}
                                    onClick={() => { void handleValidate(); }}
                                >
                                    <FaPlay aria-hidden="true" />
                                    <span>Run Validation</span>
                                </button>
                            </div>


                            {submitError && validationPhase === 'idle' && (
                                <p className="diagram-error-text">{submitError}</p>
                            )}
                        </div>

                        <div className="content-card diagram-support-card">
                                <div className="diagram-section-header">
                                    <div>
                                        <h3>Supported Diagrams</h3>
                                        <p className="light-text">Formats and diagram types accepted by the validator.</p>
                                    </div>
                                </div>
                                <div className="diagram-support-section">
                                    <span className="diagram-support-label">Formats</span>
                                    <div className="diagram-support-chips">
                                        {supportedInfo.formats.map((format) => (
                                            <span className="repository-chip" key={format}>{format}</span>
                                        ))}
                                    </div>
                                </div>
                                <div className="diagram-support-section">
                                    <span className="diagram-support-label">Types</span>
                                    <div className="diagram-support-chips">
                                        {supportedInfo.types.map((type) => (
                                            <span className="repository-chip" key={type}>{type}</span>
                                        ))}
                                    </div>
                                </div>
                        </div>
                    </div>
                )}

                {validationPhase === 'failed' && result && (
                    <div className="content-card" style={{ borderLeft: '4px solid #f59e0b' }}>
                        <div className="diagram-result-header">
                            <div>
                                <h3 style={{ marginBottom: '0.5rem' }}>Detection Could Not Complete</h3>
                                <p className="light-text" style={{ margin: 0 }}>{getDiagramFailureMessage(result)}</p>
                            </div>
                            <div className="diagram-result-actions">
                                <button className="btn-primary-sm diagram-icon-button" onClick={() => { void handleValidate(); }}>
                                    <FaPlay aria-hidden="true" />
                                    <span>Run again</span>
                                </button>
                            </div>
                        </div>
                        {result.suggestion && <p className="light-text" style={{ marginTop: '0.5rem' }}>Suggestion: {result.suggestion}</p>}
                    </div>
                )}

                {validationPhase === 'failed' && !result && submitError && (
                    <div className="content-card" style={{ borderLeft: '4px solid #f59e0b' }}>
                        <div className="diagram-result-header">
                            <div>
                                <h3 style={{ marginBottom: '0.5rem' }}>Validation Failed</h3>
                                <p className="light-text" style={{ margin: 0 }}>{getDiagramFailureMessage(null, submitError)}</p>
                            </div>
                            <div className="diagram-result-actions">
                                <button className="btn-primary-sm diagram-icon-button" onClick={() => { void handleValidate(); }}>
                                    <FaPlay aria-hidden="true" />
                                    <span>Run again</span>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {validationPhase === 'success' && result && (
                    <div className="content-card diagram-analyzed-code-card">
                        <div className="diagram-section-header">
                            <div>
                                <h3>Code Analyzed</h3>
                                <p className="light-text">{diagramName.trim() || 'diagram'}</p>
                            </div>
                            <div className="action-group diagram-result-actions" style={{ gap: '0.6rem', alignItems: 'center' }}>
                                <span className="status-badge active">
                                    {result.detected_format ?? 'n/a'}
                                </span>
                                <span className="status-badge analyzing">
                                    {result.detected_type ?? 'n/a'}
                                </span>
                                <button className="btn-outline-sm diagram-icon-button" onClick={returnToEditor}>
                                    <FaPen aria-hidden="true" />
                                    <span>Edit</span>
                                </button>
                                <button className="btn-primary-sm diagram-icon-button" onClick={startNewDiagram}>
                                    <FaPlus aria-hidden="true" />
                                    <span>New</span>
                                </button>
                            </div>
                        </div>
                        <pre className="diagram-readonly-code"><code>{diagramContent}</code></pre>
                    </div>
                )}

                {validationPhase === 'success' && result && (
                    <div className="diagram-summary-grid">
                        <div className="metric-card diagram-summary-card">
                            <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                                <div className="diagram-summary-icon critical"><FaExclamationTriangle aria-hidden="true" /></div>
                                <span className="priority-badge critical">Critical</span>
                            </div>
                            <div className="metric-value">{severityCounts.critical}</div>
                            <div className="metric-label">High/Critical Violations</div>
                        </div>
                        <div className="metric-card diagram-summary-card">
                            <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                                <div className="diagram-summary-icon warning"><FaExclamationTriangle aria-hidden="true" /></div>
                                <span className="priority-badge warning">Warning</span>
                            </div>
                            <div className="metric-value">{severityCounts.warning}</div>
                            <div className="metric-label">Medium/Warning Violations</div>
                        </div>
                        <div className="metric-card diagram-summary-card">
                            <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                                <div className="diagram-summary-icon info"><FaInfoCircle aria-hidden="true" /></div>
                                <span className="priority-badge info">Info</span>
                            </div>
                            <div className="metric-value">{severityCounts.info}</div>
                            <div className="metric-label">Low/Info Violations</div>
                        </div>
                        <div className="metric-card diagram-summary-card">
                            <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                                <div className="diagram-summary-icon total"><FaFileAlt aria-hidden="true" /></div>
                                <span className="priority-badge warning">Total</span>
                            </div>
                            <div className="metric-value">{totalViolations}</div>
                            <div className="metric-label">Total Violations</div>
                        </div>
                    </div>
                )}

                {validationPhase === 'success' && result && (
                    <div className="content-card diagram-results-card">
                        <div className="diagram-section-header">
                            <div>
                                <h3>Detected Violations</h3>
                                <p className="light-text">Review validation results and suggested fixes.</p>
                            </div>
                            <div className="action-group" style={{ gap: '0.6rem', alignItems: 'center' }}>
                                <span className="status-badge active">
                                    {result.detected_format ?? 'n/a'}
                                </span>
                                <span className="status-badge analyzing">
                                    {result.detected_type ?? 'n/a'}
                                </span>
                            </div>
                        </div>

                        {(result.violations ?? []).length === 0 && (
                            <div className="diagram-empty-state success">
                                <FaCheckCircle aria-hidden="true" />
                                <p>No violations returned for this diagram.</p>
                            </div>
                        )}

                        {(result.violations ?? []).length > 0 && (
                            <div className="diagram-table-wrap">
                                <table className="projects-table diagram-table">
                                    <thead>
                                        <tr>
                                            <th>Severity</th>
                                            <th>Category</th>
                                            <th>Element</th>
                                            <th>Description</th>
                                            <th>Suggestion</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {(result.violations ?? []).map((violation: DiagramViolation, index) => {
                                            const severityClass = getSeverityClass(violation.severity);
                                            return (
                                                <tr key={`${violation.id ?? 'v'}-${index}`}>
                                                    <td>
                                                        <span className={`priority-badge ${severityClass}`}>
                                                            {violation.severity}
                                                        </span>
                                                    </td>
                                                    <td>{violation.category ?? '—'}</td>
                                                    <td>{violation.element ?? '—'}</td>
                                                    <td>{violation.description}</td>
                                                    <td>{violation.suggestion ?? '—'}</td>
                                                </tr>
                                            );
                                        })}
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

export default VisualAnalyzer;
