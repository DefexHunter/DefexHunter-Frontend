import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { FaCheckCircle, FaExclamationTriangle, FaFileAlt, FaFileWord, FaFilter, FaSearch, FaUpload } from 'react-icons/fa';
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
    const cleanType = type.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (cleanType.toLowerCase() === 'missing measurements') {
        return 'Missing measurements';
    }
    return cleanType.replace(/\b\w/g, (char) => char.toUpperCase());
};

const getRequirementSortValue = (id?: string): number => {
    if (!id) return Number.MAX_SAFE_INTEGER;
    const numericSuffix = id.match(/(\d+)$/)?.[1];
    return numericSuffix ? Number(numericSuffix) : Number.MAX_SAFE_INTEGER;
};

const compareRequirementIds = (a?: string, b?: string): number => {
    const aIsFr = a?.startsWith('FR-');
    const bIsFr = b?.startsWith('FR-');
    if (aIsFr && !bIsFr) return -1;
    if (!aIsFr && bIsFr) return 1;

    const aIsNfr = a?.startsWith('NFR-');
    const bIsNfr = b?.startsWith('NFR-');
    if (aIsNfr && !bIsNfr) return -1;
    if (!aIsNfr && bIsNfr) return 1;

    const numericDiff = getRequirementSortValue(a) - getRequirementSortValue(b);
    if (numericDiff !== 0) return numericDiff;
    return (a ?? '').localeCompare(b ?? '', undefined, { numeric: true, sensitivity: 'base' });
};

const getIssuePrimaryRequirementId = (issue: RequirementsAnalysisIssue): string | undefined => (
    issue.requirement_id ?? issue.requirement_id_a ?? issue.requirement_id_b
);

const getIssueSecondaryRequirementId = (issue: RequirementsAnalysisIssue): string | undefined => (
    issue.requirement_id ? undefined : issue.requirement_id_b
);

const compareIssuesByRequirementId = (a: RequirementsAnalysisIssue, b: RequirementsAnalysisIssue): number => {
    const primaryDiff = compareRequirementIds(getIssuePrimaryRequirementId(a), getIssuePrimaryRequirementId(b));
    if (primaryDiff !== 0) return primaryDiff;

    const secondaryDiff = compareRequirementIds(getIssueSecondaryRequirementId(a), getIssueSecondaryRequirementId(b));
    if (secondaryDiff !== 0) return secondaryDiff;

    return getIssueTypeLabel(a.type).localeCompare(getIssueTypeLabel(b.type));
};

const getRequirementTypeLabel = (type?: string): string => {
    if (type === 'functional') return 'Functional';
    if (type === 'non-functional') return 'Non-functional';
    return 'Unclassified';
};

const xmlEscape = (value: string): string => (
    value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&apos;')
);

const sanitizeFileName = (value: string): string => (
    value.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'requirements-analysis'
);

function getIssuePhrase(issue: RequirementsAnalysisIssue): string {
    if (issue.phrase_a || issue.phrase_b) {
        return [issue.phrase_a, issue.phrase_b].filter(Boolean).join(' / ') || '—';
    }
    return issue.flagged_phrase ?? '—';
}

function getIssueExplanation(issue: RequirementsAnalysisIssue): string {
    return issue.explanation ?? issue.reason ?? '—';
}

function getIssueRequirementLabel(issue: RequirementsAnalysisIssue): string {
    if (issue.requirement_id_a || issue.requirement_id_b) {
        return `${issue.requirement_id_a ?? '—'} / ${issue.requirement_id_b ?? '—'}`;
    }
    return issue.requirement_id ?? '—';
}

function getIssuesForRequirement(requirementId: string, issues: RequirementsAnalysisIssue[]): RequirementsAnalysisIssue[] {
    return issues.filter((issue) => (
        issue.requirement_id === requirementId
        || issue.requirement_id_a === requirementId
        || issue.requirement_id_b === requirementId
    ));
}

function getDocumentXmlParagraph(text: string, options: { bold?: boolean; size?: number; color?: string } = {}): string {
    const size = options.size ? `<w:sz w:val="${options.size}"/><w:szCs w:val="${options.size}"/>` : '';
    const bold = options.bold ? '<w:b/><w:bCs/>' : '';
    const color = options.color ? `<w:color w:val="${options.color}"/>` : '';
    return `<w:p><w:r><w:rPr>${bold}${size}${color}</w:rPr><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r></w:p>`;
}

function getRequirementDocxParagraphs(
    title: string,
    requirements: RequirementsAnalysisReport['requirements'],
    issues: RequirementsAnalysisIssue[],
): string[] {
    const paragraphs: string[] = [getDocumentXmlParagraph(title, { bold: true, size: 30 })];

    if (requirements.length === 0) {
        paragraphs.push(getDocumentXmlParagraph('No requirements were classified in this section.'));
        return paragraphs;
    }

    requirements.forEach((requirement) => {
        const requirementIssues = getIssuesForRequirement(requirement.id, issues);
        const isFR = requirement.id.startsWith('FR-');
        const isNFR = requirement.id.startsWith('NFR-');
        const categoryLabel = isFR ? 'Functional' : isNFR ? 'Non-Functional' : getRequirementTypeLabel(requirement.requirement_type);

        paragraphs.push(getDocumentXmlParagraph(`${requirement.id} - ${requirement.text}`, { bold: true, size: 24 }));
        paragraphs.push(getDocumentXmlParagraph(`Type: ${categoryLabel}`));

        if (requirementIssues.length === 0) {
            paragraphs.push(getDocumentXmlParagraph('Issues: None detected.'));
            return;
        }

        paragraphs.push(getDocumentXmlParagraph('Issues:', { bold: true }));
        requirementIssues.forEach((issue, index) => {
            paragraphs.push(getDocumentXmlParagraph(`${index + 1}. ${getIssueTypeLabel(issue.type)} (${issue.severity ?? 'unknown'})`, { bold: true }));
            if (issue.type.toLowerCase() === 'inconsistency') {
                paragraphs.push(getDocumentXmlParagraph(`Phrase A: ${issue.phrase_a ?? '—'}`));
                paragraphs.push(getDocumentXmlParagraph(`Phrase B: ${issue.phrase_b ?? '—'}`));
            } else {
                paragraphs.push(getDocumentXmlParagraph(`Flagged phrase: ${issue.flagged_phrase ?? '—'}`));
            }
            paragraphs.push(getDocumentXmlParagraph(`Explanation: ${getIssueExplanation(issue)}`));
            paragraphs.push(getDocumentXmlParagraph(`Suggested rewrite: ${issue.suggested_rewrite ?? '—'}`));
            paragraphs.push(getDocumentXmlParagraph(`Impacted quality attribute: ${issue.impacted_quality_attribute ?? '—'}`));
        });
    });

    return paragraphs;
}

const crcTable = Array.from({ length: 256 }, (_, index) => {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
        value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    return value >>> 0;
});

function crc32(data: Uint8Array): number {
    let crc = 0xffffffff;
    data.forEach((byte) => {
        crc = (crcTable[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
    });
    return (crc ^ 0xffffffff) >>> 0;
}

function writeUint16(value: number): Uint8Array {
    return new Uint8Array([value & 0xff, (value >>> 8) & 0xff]);
}

function writeUint32(value: number): Uint8Array {
    return new Uint8Array([value & 0xff, (value >>> 8) & 0xff, (value >>> 16) & 0xff, (value >>> 24) & 0xff]);
}

function concatBytes(parts: Uint8Array[]): Uint8Array {
    const totalLength = parts.reduce((sum, part) => sum + part.length, 0);
    const output = new Uint8Array(totalLength);
    let offset = 0;
    parts.forEach((part) => {
        output.set(part, offset);
        offset += part.length;
    });
    return output;
}

function createZip(files: Array<{ name: string; content: string }>): Uint8Array {
    const encoder = new TextEncoder();
    const localParts: Uint8Array[] = [];
    const centralParts: Uint8Array[] = [];
    let offset = 0;

    files.forEach((file) => {
        const name = encoder.encode(file.name);
        const content = encoder.encode(file.content);
        const checksum = crc32(content);

        const localHeader = concatBytes([
            writeUint32(0x04034b50),
            writeUint16(20),
            writeUint16(0),
            writeUint16(0),
            writeUint16(0),
            writeUint16(0),
            writeUint32(checksum),
            writeUint32(content.length),
            writeUint32(content.length),
            writeUint16(name.length),
            writeUint16(0),
            name,
            content,
        ]);

        localParts.push(localHeader);

        centralParts.push(concatBytes([
            writeUint32(0x02014b50),
            writeUint16(20),
            writeUint16(20),
            writeUint16(0),
            writeUint16(0),
            writeUint16(0),
            writeUint16(0),
            writeUint32(checksum),
            writeUint32(content.length),
            writeUint32(content.length),
            writeUint16(name.length),
            writeUint16(0),
            writeUint16(0),
            writeUint16(0),
            writeUint16(0),
            writeUint32(0),
            writeUint32(offset),
            name,
        ]));

        offset += localHeader.length;
    });

    const centralDirectory = concatBytes(centralParts);
    const endRecord = concatBytes([
        writeUint32(0x06054b50),
        writeUint16(0),
        writeUint16(0),
        writeUint16(files.length),
        writeUint16(files.length),
        writeUint32(centralDirectory.length),
        writeUint32(offset),
        writeUint16(0),
    ]);

    return concatBytes([...localParts, centralDirectory, endRecord]);
}

function createRequirementsDocx(report: RequirementsAnalysisReport, requirements: RequirementsAnalysisReport['requirements'], issues: RequirementsAnalysisIssue[]): Blob {
    const functionalRequirements = requirements.filter((requirement) => requirement.requirement_type === 'functional');
    const nonFunctionalRequirements = requirements.filter((requirement) => requirement.requirement_type === 'non-functional');
    const paragraphs = [
        getDocumentXmlParagraph('Requirements Analysis Report', { bold: true, size: 36 }),
        getDocumentXmlParagraph(`Source file: ${report.file_name}`),
        getDocumentXmlParagraph(`Total requirements: ${requirements.length}`),
        getDocumentXmlParagraph(`Total issues: ${issues.length}`),
        getDocumentXmlParagraph(''),
        ...getRequirementDocxParagraphs('Functional Requirements', functionalRequirements, issues),
        getDocumentXmlParagraph(''),
        ...getRequirementDocxParagraphs('Non-Functional Requirements', nonFunctionalRequirements, issues),
        getDocumentXmlParagraph(''),
        getDocumentXmlParagraph('All Issues', { bold: true, size: 30 }),
        ...(issues.length === 0
            ? [getDocumentXmlParagraph('No issues detected.')]
            : issues.map((issue, index) => getDocumentXmlParagraph(
                `${index + 1}. ${getIssueTypeLabel(issue.type)} | Requirement: ${getIssueRequirementLabel(issue)} | Severity: ${issue.severity ?? 'unknown'} | Flagged phrase: ${getIssuePhrase(issue)} | Explanation: ${getIssueExplanation(issue)}`,
            ))),
    ];

    const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${paragraphs.join('\n')}
    <w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`;

    const zip = createZip([
        {
            name: '[Content_Types].xml',
            content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`,
        },
        {
            name: '_rels/.rels',
            content: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`,
        },
        {
            name: 'word/document.xml',
            content: documentXml,
        },
    ]);

    const zipBuffer = zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer;
    return new Blob([zipBuffer], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

function TextualAnalyzer() {
    const initialCache = useMemo(() => readRequirementsAnalyzerCache(), []);
    const [selectedFile, setSelectedFile] = useState<File | null>(() => getCachedRequirementsFile());
    const [result, setResult] = useState<RequirementsAnalysisReport | null>(() => initialCache?.result ?? null);
    const [isSubmitting, setIsSubmitting] = useState(() => isRequirementsAnalysisRunning());
    const [submitError, setSubmitError] = useState<string | null>(() => initialCache?.submitError ?? null);
    const [showRequirements, setShowRequirements] = useState(() => initialCache?.showRequirements ?? false);
    const [activeFilter, setActiveFilter] = useState<SeverityFilter>(() => initialCache?.activeFilter ?? 'all');
    const [categoryFilter, setCategoryFilter] = useState<'all' | 'functional' | 'non-functional'>('all');
    const [isDragging, setIsDragging] = useState(false);

    const issues = useMemo(
        () => [...(result?.issues ?? [])].sort(compareIssuesByRequirementId),
        [result?.issues],
    );
    const requirements = useMemo(
        () => [...(result?.requirements ?? [])].sort((a, b) => compareRequirementIds(a.id, b.id)),
        [result?.requirements],
    );
    const requirementsById = useMemo(
        () => new Map(requirements.map((requirement) => [requirement.id, requirement.text])),
        [requirements],
    );

    const filteredRequirements = useMemo(() => {
        if (categoryFilter === 'all') return requirements;
        if (categoryFilter === 'functional') {
            return requirements.filter((req) => req.id.startsWith('FR-') || req.requirement_type === 'functional');
        }
        return requirements.filter((req) => req.id.startsWith('NFR-') || req.requirement_type === 'non-functional');
    }, [categoryFilter, requirements]);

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
                setCategoryFilter('all');
                setSubmitError(null);
            })
            .catch((err: unknown) => {
                if (!isActive) return;
                setResult(null);
                let msg = err instanceof Error ? err.message : 'Analysis request failed.';
                if (msg.includes('too large') || msg.includes('800000')) {
                    msg = "The document is too large. Please split it into smaller sections or remove excessive tables/media and try again.";
                }
                setSubmitError(msg);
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
        setCategoryFilter('all');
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
        setCategoryFilter('all');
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
            setCategoryFilter('all');
            setSubmitError(null);
        } catch (err: unknown) {
            setResult(null);
            let msg = err instanceof Error ? err.message : 'Analysis request failed.';
            if (msg.includes('too large') || msg.includes('800000')) {
                msg = "The document is too large. Please split it into smaller sections or remove excessive tables/media and try again.";
            }
            setSubmitError(msg);
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDrop = (event: DragEvent<HTMLLabelElement>): void => {
        event.preventDefault();
        setIsDragging(false);
        handleFileChange(event.dataTransfer.files?.[0] ?? null);
    };

    const renderIssueRequirement = (issue: RequirementsAnalysisIssue) => {
        const renderRequirementLine = (requirementId?: string) => (
            <div className="requirements-reference-line" key={requirementId ?? 'missing'}>
                <strong>{requirementId ?? '—'}</strong>
                <p>{requirementId ? requirementsById.get(requirementId) ?? 'Requirement text was not returned.' : 'Requirement id was not returned.'}</p>
            </div>
        );

        if (issue.requirement_id_a || issue.requirement_id_b) {
            return (
                <div className="requirements-reference-stack">
                    {renderRequirementLine(issue.requirement_id_a)}
                    {renderRequirementLine(issue.requirement_id_b)}
                </div>
            );
        }

        return renderRequirementLine(issue.requirement_id);
    };

    const renderIssueEvidence = (issue: RequirementsAnalysisIssue) => {
        const isInconsistency = issue.type.toLowerCase() === 'inconsistency';
        if (isInconsistency) {
            return (
                <div className="requirements-inconsistency-evidence">
                    <div className="inconsistency-item">
                        <span className="inconsistency-label">Phrase A:</span>
                        <strong>{issue.phrase_a ?? '—'}</strong>
                    </div>
                    <div className="inconsistency-item">
                        <span className="inconsistency-label">Phrase B:</span>
                        <strong>{issue.phrase_b ?? '—'}</strong>
                    </div>
                    <small style={{ marginTop: '0.4rem', display: 'block' }}>{getIssueExplanation(issue)}</small>
                </div>
            );
        }

        return (
            <p>
                <strong>{issue.flagged_phrase ?? '—'}</strong>
                <small>{getIssueExplanation(issue)}</small>
            </p>
        );
    };

    const handleDownloadDocx = (): void => {
        if (!result) return;
        const blob = createRequirementsDocx(result, requirements, issues);
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${sanitizeFileName(result.file_name)}-requirements-analysis.docx`;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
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
                                className="btn-outline-sm requirements-download-button"
                                onClick={handleDownloadDocx}
                                type="button"
                            >
                                <FaFileWord />
                                <span>Download Requirements Report</span>
                            </button>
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
                                <div className="requirements-filter-group" aria-label="Filter requirements by category" style={{ marginRight: '1rem' }}>
                                    {(['all', 'functional', 'non-functional'] as const).map((cat) => (
                                        <button
                                            className={`requirements-filter-button ${categoryFilter === cat ? 'active' : ''}`}
                                            key={cat}
                                            onClick={() => setCategoryFilter(cat)}
                                            type="button"
                                            style={{ minHeight: '32px', padding: '0.3rem 0.6rem', fontSize: '0.75rem' }}
                                        >
                                            <span>{cat === 'all' ? 'All' : cat === 'functional' ? 'Functional (FR)' : 'Non-Functional (NFR)'}</span>
                                        </button>
                                    ))}
                                </div>
                                <span className="score-badge">{filteredRequirements.length} / {requirements.length} total</span>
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
                                        {filteredRequirements.map((req) => {
                                            const isFR = req.id.startsWith('FR-');
                                            const isNFR = req.id.startsWith('NFR-');
                                            const badgeClass = isFR ? 'functional' : isNFR ? 'non-functional' : req.requirement_type;
                                            const badgeLabel = isFR ? 'Functional' : isNFR ? 'Non-Functional' : getRequirementTypeLabel(req.requirement_type);
                                            return (
                                                <article className="requirements-list-item" key={req.id}>
                                                    <span className="requirements-list-id">{req.id}</span>
                                                    <p>{req.text}</p>
                                                    <span className={`requirements-type-badge ${badgeClass}`}>
                                                        {badgeLabel}
                                                    </span>
                                                </article>
                                            );
                                        })}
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
                                                <div className="requirements-field requirements-reference-field">
                                                    <span>Requirement</span>
                                                    {renderIssueRequirement(issue)}
                                                </div>
                                                <div className="requirements-field compact">
                                                    <span>Quality attribute</span>
                                                    <strong>{issue.impacted_quality_attribute ?? '—'}</strong>
                                                </div>
                                                <div className="requirements-field requirements-evidence-field">
                                                    <span>Flagged phrase & explanation</span>
                                                    {renderIssueEvidence(issue)}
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
