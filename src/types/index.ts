export interface Project {
    id: number;
    title: string;
    description: string;
    status: 'Active' | 'In Progress' | 'Archived';
    lastUpdated: string;
    icon: string;
    users: number;
}

// ── Project Service API Types ─────────────────────────────────────

export interface ApiProject {
    id: string;
    name: string;
    repo_full_name: string;
    branch: string;
    last_commit_sha: string;
    status: 'ACTIVE' | 'ARCHIVED';
    user_id: string;
    created_at: string;
    updated_at: string;
}

export interface ApiProjectCreate {
    name: string;
    repo_full_name: string;
    branch: string;
}

export interface GitHubRepo {
    id: number;
    full_name: string;
    private: boolean;
    default_branch: string;
    description: string | null;
    html_url: string;
}

export interface GitHubBranch {
    name: string;
    commit_sha: string;
}

export interface JM1Metrics {
    LOC_BLANK: number;
    BRANCH_COUNT: number;
    LOC_CODE_AND_COMMENT: number;
    LOC_COMMENTS: number;
    CYCLOMATIC_COMPLEXITY: number;
    DESIGN_COMPLEXITY: number;
    ESSENTIAL_COMPLEXITY: number;
    LOC_EXECUTABLE: number;
    HALSTEAD_CONTENT: number;
    HALSTEAD_DIFFICULTY: number;
    HALSTEAD_EFFORT: number;
    HALSTEAD_ERROR_EST: number;
    HALSTEAD_LENGTH: number;
    HALSTEAD_LEVEL: number;
    HALSTEAD_PROG_TIME: number;
    HALSTEAD_VOLUME: number;
    NUM_OPERANDS: number;
    NUM_OPERATORS: number;
    NUM_UNIQUE_OPERANDS: number;
    NUM_UNIQUE_OPERATORS: number;
    LOC_TOTAL: number;
}

export interface FunctionMetrics extends Partial<JM1Metrics> {
    function_name: string;
    start_line: number;
    end_line: number;
}

export interface FileMetrics {
    id: string;
    project_id: string;
    file_path: string;
    commit_sha: string;
    metrics_json: JM1Metrics | null;
    function_metrics: FunctionMetrics[] | null;
    status: 'PENDING' | 'COMPLETED' | 'FAILED';
    error_message: string | null;
    created_at: string;
}

export interface ExtractionStatus {
    project_id: string;
    total: number;
    completed: number;
    failed: number;
    pending: number;
}

export interface ProjectFileContent {
    project_id: string;
    repo_full_name: string;
    path: string;
    ref: string;
    commit_sha: string | null;
    branch: string;
    sha: string;
    size: number;
    encoding: string;
    content: string | null;
    content_base64: string | null;
    is_binary: boolean;
}

export interface AnalyzeStartedResponse {
    project_id: string;
    message: string;
    scan_id: string | null;
}

export type ProjectAnalysisModuleStatus = 'Not Started' | 'In Progress' | 'Ready' | 'Failed';

export interface ProjectAnalysisStatusResponse {
    status: ProjectAnalysisModuleStatus;
    commit_sha: string | null;
}

export interface LatestCommitResponse {
    commit_sha: string;
}

// ── Dashboard Workflow Types ──────────────────────────────────────

export type WorkflowStepStatus =
    | 'not_started'
    | 'queued'
    | 'running'
    | 'ready'
    | 'failed'
    | 'stale';

export type DashboardWorkflowStep = 'repository' | 'metrics' | 'ml' | 'sca' | 'risk' | 'report';

export interface DashboardProjectsResponse {
    generated_at: string;
    projects: DashboardProjectSummary[];
}

export interface DashboardProjectSummary {
    project: DashboardProjectInfo;
    workflow: DashboardWorkflow;
    summary: DashboardAnalysisSummary;
    artifacts: DashboardArtifacts;
}

export interface DashboardProjectInfo {
    id: string;
    name: string;
    repo_full_name: string;
    branch: string;
    status: string;
    current_commit_sha: string | null;
    created_at: string;
    updated_at: string;
    last_activity_at: string | null;
    last_analysis_started_at: string | null;
    last_analysis_completed_at: string | null;
}

export interface DashboardWorkflow {
    overall_status: WorkflowStepStatus;
    progress_percent: number;
    next_step: DashboardWorkflowStep | null;
    next_step_label: string;
    steps: Record<DashboardWorkflowStep, DashboardStepStatus>;
}

export interface DashboardStepStatus {
    status: WorkflowStepStatus;
    label: string;
    commit_sha: string | null;
    current_commit_sha: string | null;
    is_current_commit: boolean;
    started_at: string | null;
    completed_at: string | null;
    updated_at: string | null;
    progress_percent: number | null;
    error_message: string | null;
    artifact_id: string | null;
    artifact_available: boolean;
}

export interface DashboardAnalysisSummary {
    total_files: number | null;
    metrics_files_completed: number | null;
    metrics_files_failed: number | null;
    ml_total_files: number | null;
    ml_defective_files: number | null;
    ml_defect_ratio: number | null;
    sca_issue_count: number | null;
    sca_high_severity_count: number | null;
    risk_level: string | null;
    risk_score: number | null;
    risk_total_files: number | null;
    risk_outlier_count: number | null;
}

export interface DashboardArtifacts {
    latest_sca_scan_id: string | null;
    latest_risk_assessment_id: string | null;
    combined_report_available: boolean;
    combined_report_formats: Array<'pdf' | 'docx' | 'csv'>;
}

export interface LatestMlPredictionSummary {
    project_id: string;
    commit_sha: string | null;
    current_commit_sha: string | null;
    is_current_commit: boolean;
    status: WorkflowStepStatus;
    total_files: number | null;
    defective_files: number | null;
    defect_ratio: number | null;
    generated_at: string | null;
    error_message: string | null;
    predictions_available: boolean;
}

export interface LatestProjectPredictionResult {
    project_id: string;
    commit_sha: string | null;
    current_commit_sha: string | null;
    is_current_commit: boolean;
    status: WorkflowStepStatus;
    generated_at: string | null;
    error_message: string | null;
    model_info: MlModelInfo | null;
    predictions: MlPredictionItem[];
    summary: {
        total_files: number;
        defective_files: number;
        clean_files: number;
        defect_ratio: number;
    };
}

// ── Fuzzy Risk Assessment Types ───────────────────────────────────

export type RiskLevel = 'VERY_HIGH' | 'HIGH' | 'MEDIUM' | 'LOW' | 'VERY_LOW';

export interface RiskAssessmentMemberships {
    [variable: string]: Record<string, number>;
}

export interface RiskAssessmentOutlierInfo {
    is_outlier: boolean;
    outlier_type: string | null;
    outlier_direction: string | null;
    details: Record<string, unknown>;
}

export interface RiskAssessmentKeyFactor {
    variable: string;
    dominant_state: string;
    dominant_degree: number;
    description: string;
}

export interface RiskAssessmentFileResult {
    file_path: string;
    defect_probability: number;
    risk_score: number;
    risk_level: RiskLevel;
    confidence: number;
    memberships?: RiskAssessmentMemberships;
    outlier_info?: RiskAssessmentOutlierInfo;
    explanation: string;
    key_factors?: RiskAssessmentKeyFactor[];
}

export interface RiskAssessmentSummary {
    overall_risk_level: RiskLevel;
    overall_risk_score: number;
    very_high_risk_count: number;
    high_risk_count: number;
    medium_risk_count: number;
    low_risk_count: number;
    very_low_risk_count: number;
    outlier_count: number;
    total_files: number;
    is_adaptive: boolean;
}

export interface RiskAssessmentResponse {
    project_id: string;
    file_results: RiskAssessmentFileResult[];
    project_summary: RiskAssessmentSummary;
}

// ── SCA + ML Integration Types ────────────────────────────────────

export type ScaStatus =
    | 'queued'
    | 'fetching'
    | 'detecting'
    | 'analyzing'
    | 'parsing'
    | 'enriching'
    | 'running'
    | 'completed'
    | 'failed';

export interface ScaLanguage {
    key: string;
    name: string;
    extensions: string[];
}

export interface ScaLanguagesResponse {
    languages: ScaLanguage[];
}

export interface ScaScanStartRequest {
    project_id: string;
    language?: string | null;
    enable_llm?: boolean;
    llm_workers?: number;
}

export interface ScaStatistics {
    by_severity?: Record<string, number>;
    by_category?: Record<string, number>;
    by_tag?: Record<string, number>;
}

export interface ScaFuzzyProjectSummary {
    max_security_severity?: number;
    security_affected_file_count?: number;
    max_alert_severity?: number;
    alert_affected_file_count?: number;
}

export interface ScaFuzzyPerFileEntry {
    alert_severity?: number;
    security_severity?: number;
    severity_score?: number;
    security_score?: number;
}

export interface ScaFuzzyInputs {
    alert_severity?: number;
    security_severity?: number;
    severity_score?: number;
    security_score?: number;
    error_ratio?: number;
    warning_ratio?: number;
    project_summary?: ScaFuzzyProjectSummary;
    per_file?: Record<string, ScaFuzzyPerFileEntry>;
    [key: string]: unknown;
}

export interface ScaScanStartResponse {
    scan_id: string;
    status: ScaStatus;
    message: string;
}

export interface ScaLlmAnalysis {
    summary?: string;
    classification?: string;
    fix?: string;
}

export interface ScaIssue {
    rule_id?: string;
    file: string;
    category: string;
    severity: string;
    message: string;
    tags: string[];
    security_severity?: string | null;
    occurrences?: number;
    risk?: number | null;
    code?: string | null;
    llm_analysis?: ScaLlmAnalysis | null;
}

export interface ScaScanResult {
    scan_id?: string;
    id?: string;
    status: ScaStatus;
    progress?: string | null;
    language?: string | null;
    total_issues?: number;
    statistics?: ScaStatistics;
    fuzzy_inputs?: ScaFuzzyInputs;
    issues: ScaIssue[] | null;
    error_message?: string | null;
    created_at?: string | null;
    started_at?: string | null;
    completed_at?: string | null;
}

export interface MlPredictionItem {
    file_path: string;
    defect_probability: number;
    is_defective: boolean;
}

export interface MlPredictionResponse {
    project_id?: string | null;
    total_files: number;
    defective_files: number;
    defect_ratio: number;
    predictions: MlPredictionItem[];
    ensemble_weights?: Record<string, number>;
}

export interface MlModelInfo {
    rf_model_type?: string;
    xgb_model_type?: string;
    svm_model_type?: string;
    feature_names?: string[];
    n_features?: number;
    ensemble_weights?: Record<string, number>;
    ensemble_path?: string;
    status?: 'loaded' | 'not_loaded';
}

// ── Diagram Validation Integration Types ───────────────────────────

export type DiagramFormat = 'plantuml' | 'mermaid' | 'xmi';
export type DiagramType = 'class' | 'sequence' | 'activity' | 'usecase';

export interface DiagramValidationRequest {
    diagram_file: File;
    diagram_name?: string;
    format?: DiagramFormat;
    diagram_type?: DiagramType;
}

export interface DiagramValidationSummary {
    total_violations?: number;
    critical_violations?: number;
    high_violations?: number;
    medium_violations?: number;
    low_violations?: number;
    high?: number;
    medium?: number;
    low?: number;
    defect_score?: number;
    risk_level?: string;
    risk_score?: number;
    confidence?: number;
}

export interface DiagramViolation {
    id?: string | number;
    severity: string;
    category?: string;
    element?: string;
    description: string;
    suggestion?: string;
}

export interface DiagramValidationResponse {
    detection_successful: boolean;
    detection_method?: string | null;
    detected_format?: string | null;
    detected_type?: string | null;
    validation_id?: string | null;
    diagram_name?: string | null;
    timestamp?: string | null;
    summary?: DiagramValidationSummary | null;
    violations?: DiagramViolation[];
    metrics?: Record<string, unknown> | null;
    error?: string | null;
    suggestion?: string | null;
}

export interface DiagramSupportedCombination {
    diagram_type: string;
    format: string;
}

export interface DiagramSupportedResponse {
    formats: string[];
    types: string[];
    combinations: DiagramSupportedCombination[];
}

export interface DiagramValidationHealth {
    status: string;
    service: string;
    version: string;
}

export interface Report {
    id: number;
    name: string;
    type: 'PDF' | 'CSV' | 'JSON' | 'XML';
    date: string;
    size: string;
    status: 'Completed' | 'Processing' | 'Failed';
}

// ── Combined Project Report API Types ─────────────────────────────

export type ReportExportFormat = 'pdf' | 'docx' | 'csv';

export interface AnalyticsStats {
    totalScans: number;
    vulnerabilitiesFound: number;
    mitigationRate: number;
    scansTrend: number;
    vulnerabilitiesTrend: number;
    mitigationTrend: number;
}

export interface ChartData {
    labels: string[];
    values: number[];
}

export interface User {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    role: string;
    bio?: string;
}

// ── Authentication ────────────────────────────────────────────────
export interface AuthUser {
    id: string;
    username: string;
    role: string;
    github_id: string | null;
    created_at: string;
    // URL returned by backend (relative like /profile_pictures/<uuid>.png)
    profile_picture_url?: string | null;
    email?: string | null;
}

export interface TokenResponse {
    access_token: string;
    refresh_token: string;
    token_type: string;
}

export interface RefreshResponse {
    access_token: string;
    token_type: string;
}

// ── Requirements Analysis API Types ─────────────────────────────────

export interface RequirementsAnalysisIssue {
    type: string;
    requirement_id?: string;
    requirement_id_a?: string;
    requirement_id_b?: string;
    flagged_phrase?: string;
    phrase_a?: string;
    phrase_b?: string;
    reason?: string;
    severity?: string;
    explanation?: string;
    suggested_rewrite?: string;
    impacted_quality_attribute?: string;
}

export interface RequirementsAnalysisRequirement {
    id: string;
    text: string;
}

export interface RequirementsAnalysisReport {
    file_name: string;
    requirements: RequirementsAnalysisRequirement[];
    issues: RequirementsAnalysisIssue[];
}
