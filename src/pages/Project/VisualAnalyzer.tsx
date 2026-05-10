import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import Sidebar from '../../components/layout/Sidebar';
import {
    getDiagramValidationHealth,
    validateDiagram,
} from '../../services/diagramValidationService';
import type {
    DiagramValidationResponse,
    DiagramValidationSummary,
    DiagramViolation,
} from '../../types';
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

User "1" --> "*" Order : creates
@enduml`;

function getSeverityClass(severity: string): 'critical' | 'warning' | 'info' {
    const normalized = severity.toLowerCase();
    if (normalized === 'critical' || normalized === 'high' || normalized === 'error') return 'critical';
    if (normalized === 'medium' || normalized === 'warning') return 'warning';
    return 'info';
}

const formControlStyle: CSSProperties = {
    width: '100%',
    padding: '0.75rem 1rem',
    border: '1px solid var(--border)',
    borderRadius: 8,
    background: 'var(--bg-muted)',
    color: 'var(--text-main)',
    fontSize: '0.95rem',
};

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

function VisualAnalyzer() {
    const [healthStatus, setHealthStatus] = useState<string>('unknown');
    const [bootstrapError, setBootstrapError] = useState<string | null>(null);

    const [diagramName, setDiagramName] = useState('diagram');
    const [diagramContent, setDiagramContent] = useState(DEFAULT_DIAGRAM);

    const [result, setResult] = useState<DiagramValidationResponse | null>(null);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

    useEffect(() => {
        let active = true;

        const bootstrap = async (): Promise<void> => {
            setBootstrapError(null);

            try {
                const health = await getDiagramValidationHealth().catch(() => null);

                if (!active) return;
                setHealthStatus(health?.status ?? 'unknown');
            } catch (err: unknown) {
                if (!active) return;
                setBootstrapError(err instanceof Error ? err.message : 'Failed to load diagram validator metadata.');
            }
        };

        void bootstrap();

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

        setIsSubmitting(true);
        setSubmitError(null);

        try {
            const response = await validateDiagram({
                diagram_file: buildDiagramFile(content),
                diagram_name: diagramName.trim() || undefined,
            });
            setResult(response);
        } catch (err: unknown) {
            setResult(null);
            setSubmitError(err instanceof Error ? err.message : 'Validation request failed.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleExport = (): void => {
        if (!result) return;
        const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = `${(diagramName || 'diagram_validation').replace(/\s+/g, '_')}.json`;
        document.body.append(anchor);
        anchor.click();
        anchor.remove();
        URL.revokeObjectURL(url);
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
                            <h2 className="breadcrumb-title">Diagram Analyzer</h2>
                            <p className="breadcrumb-repo">
                                Analyze diagrams for structural issues and rule violations
                                {' • '}
                                Service: {healthStatus}
                            </p>
                        </div>
                    </div>
                    <div className="header-controls">
                        <button className="btn-outline-sm" onClick={handleExport} disabled={!result}>Export Report</button>
                    </div>
                </div>

                <div className="analysis-layout-split">
                    <div className="analysis-left-col">
                        <div className="content-card" style={{ padding: '1.25rem' }}>
                            <h3 style={{ marginBottom: '0.75rem' }}>Validate Diagram</h3>
                            <p className="light-text" style={{ marginBottom: '1rem' }}>
                                Paste your diagram source and run validation.
                            </p>

                            <div style={{ display: 'grid', gap: '0.75rem' }}>
                                <input
                                    style={formControlStyle}
                                    placeholder="Diagram name (optional)"
                                    value={diagramName}
                                    onChange={(e) => setDiagramName(e.target.value)}
                                />

                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                                    <label className="btn-outline-sm" style={{ cursor: 'pointer' }}>
                                        Upload .txt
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
                                    <span className="light-text">
                                        {uploadedFileName ?? 'No file selected'}
                                    </span>
                                </div>

                                <textarea
                                    style={{ ...formControlStyle, minHeight: 210, resize: 'vertical', fontFamily: 'monospace' }}
                                    value={diagramContent}
                                    onChange={(e) => setDiagramContent(e.target.value)}
                                    placeholder="Paste PlantUML/Mermaid/XMI content"
                                />

                                <button
                                    className="btn-primary-sm"
                                    style={{ width: 'fit-content' }}
                                    disabled={!canSubmit}
                                    onClick={() => { void handleValidate(); }}
                                >
                                    {isSubmitting ? 'Validating...' : 'Run Validation'}
                                </button>
                            </div>

                            {bootstrapError && (
                                <p className="light-text" style={{ color: '#ef4444', marginTop: '0.9rem' }}>{bootstrapError}</p>
                            )}
                            {submitError && (
                                <p className="light-text" style={{ color: '#ef4444', marginTop: '0.9rem' }}>{submitError}</p>
                            )}
                        </div>
                    </div>

                    <div className="analysis-right-col" style={{ flex: 1.5 }}>
                        <div className="content-card">
                            <div className="card-header-flex">
                                <h3>Input Preview</h3>
                                <span className="tag-item">
                                    {(result?.detected_type ?? 'auto').toString().toUpperCase()}
                                </span>
                            </div>
                            <div className="code-viewer" style={{ height: 300 }}>
                                {diagramContent.split('\n').map((line, index) => (
                                    <div className="code-line" key={`${index}-${line}`}>
                                        <span className="line-num">{index + 1}</span>
                                        <span className="code-content">{line}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                </div>

                {result && !result.detection_successful && (
                    <div className="content-card" style={{ borderLeft: '4px solid #f59e0b' }}>
                        <h3 style={{ marginBottom: '0.5rem' }}>Detection Could Not Complete</h3>
                        <p className="light-text" style={{ margin: 0 }}>{result.error ?? 'The service could not detect diagram format/type.'}</p>
                        {result.suggestion && <p className="light-text" style={{ marginTop: '0.5rem' }}>Suggestion: {result.suggestion}</p>}
                    </div>
                )}

                <div className="metrics-grid">
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟦</div>
                            <span className="priority-badge critical">Critical</span>
                        </div>
                        <div className="metric-value">{severityCounts.critical}</div>
                        <div className="metric-label">High/Critical Violations</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟦</div>
                            <span className="priority-badge warning">Warning</span>
                        </div>
                        <div className="metric-value">{severityCounts.warning}</div>
                        <div className="metric-label">Medium/Warning Violations</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟦</div>
                            <span className="priority-badge info">Info</span>
                        </div>
                        <div className="metric-value">{severityCounts.info}</div>
                        <div className="metric-label">Low/Info Violations</div>
                    </div>
                    <div className="metric-card">
                        <div className="card-header-flex" style={{ marginBottom: '0.5rem' }}>
                            <div className="metric-icon blue" style={{ marginBottom: 0 }}>🟦</div>
                            <span className="priority-badge warning">Total</span>
                        </div>
                        <div className="metric-value">{totalViolations}</div>
                        <div className="metric-label">Total Violations</div>
                    </div>
                </div>

                <div className="content-card">
                    <div className="card-header-flex">
                        <h3>Detected Violations</h3>
                        <div className="action-group" style={{ gap: '0.6rem', alignItems: 'center' }}>
                            <span className="status-badge active">
                                {result?.detected_format ?? 'n/a'}
                            </span>
                            <span className="status-badge analyzing">
                                {result?.detected_type ?? 'n/a'}
                            </span>
                        </div>
                    </div>

                    {!result && (
                        <p className="light-text">Run validation to see violations and metrics.</p>
                    )}

                    {result && (result.violations ?? []).length === 0 && (
                        <p className="light-text">No violations returned for this diagram.</p>
                    )}

                    {result && (result.violations ?? []).length > 0 && (
                        <div style={{ overflowX: 'auto' }}>
                            <table className="projects-table">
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

            </main>
        </div>
    );
}

export default VisualAnalyzer;
