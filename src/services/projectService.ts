import type {
    AnalyzeStartedResponse,
    ApiProject,
    ApiProjectCreate,
    GitHubRepo,
    GitHubBranch,
    FileMetrics,
    ExtractionStatus,
    RiskAssessmentResponse,
    ProjectFileContent,
    ProjectAnalysisStatusResponse,
    LatestCommitResponse,
    DashboardProjectsResponse,
    DashboardProjectSummary,
    LatestProjectPredictionResult,
    LatestMlPredictionSummary,
    ScaScanStartRequest,
    ScaScanStartResponse,
} from '../types';
import { authenticatedApiFetch, authenticatedApiJson, throwApiError } from './apiClient';

// ── GitHub Helper Endpoints ───────────────────────────────────────

export async function listGitHubRepos(): Promise<GitHubRepo[]> {
    return authenticatedApiJson<GitHubRepo[]>('/projects/github/repos');
}

export async function listGitHubBranches(owner: string, repo: string): Promise<GitHubBranch[]> {
    return authenticatedApiJson<GitHubBranch[]>(`/projects/github/repos/${owner}/${repo}/branches`);
}

// ── Project CRUD ──────────────────────────────────────────────────

export async function listProjects(): Promise<ApiProject[]> {
    return authenticatedApiJson<ApiProject[]>('/projects');
}

export async function getProject(projectId: string): Promise<ApiProject> {
    return authenticatedApiJson<ApiProject>(`/projects/${projectId}`);
}

export async function createProject(data: ApiProjectCreate): Promise<ApiProject> {
    return authenticatedApiJson<ApiProject>('/projects', {
        method: 'POST',
        body: JSON.stringify(data),
    });
}

export async function deleteProject(projectId: string): Promise<void> {
    const res = await authenticatedApiFetch(`/projects/${projectId}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) await throwApiError(res);
}

// ── Metrics Endpoints ─────────────────────────────────────────────

export async function getProjectMetrics(projectId: string): Promise<FileMetrics[]> {
    return authenticatedApiJson<FileMetrics[]>(`/projects/${projectId}/metrics`);
}

export async function getProjectFile(projectId: string, filePath: string): Promise<ProjectFileContent> {
    const encodedPath = filePath
        .split('/')
        .map((part) => encodeURIComponent(part))
        .join('/');
    return authenticatedApiJson<ProjectFileContent>(`/projects/${projectId}/files/${encodedPath}`);
}

export async function getExtractionStatus(projectId: string): Promise<ExtractionStatus> {
    return authenticatedApiJson<ExtractionStatus>(`/projects/${projectId}/metrics/status`);
}

export async function triggerExtraction(projectId: string): Promise<{ message: string; project_id: string }> {
    return authenticatedApiJson<{ message: string; project_id: string }>(`/projects/${projectId}/metrics/extract`, { method: 'POST' });
}

export async function getProjectModuleStatus(
    projectId: string,
    module: 'metrics' | 'ml' | 'sca' | 'analysis',
): Promise<ProjectAnalysisStatusResponse> {
    return authenticatedApiJson<ProjectAnalysisStatusResponse>(`/projects/${projectId}/status/${module}`);
}

export async function getLatestProjectCommit(projectId: string): Promise<LatestCommitResponse> {
    return authenticatedApiJson<LatestCommitResponse>(`/projects/${projectId}/latest-commit`);
}

// ── Dashboard / Workflow Status Endpoints ─────────────────────────

export async function getDashboardProjects(): Promise<DashboardProjectsResponse> {
    return authenticatedApiJson<DashboardProjectsResponse>('/dashboard/projects');
}

export async function getProjectWorkflowStatus(projectId: string): Promise<DashboardProjectSummary> {
    return authenticatedApiJson<DashboardProjectSummary>(`/projects/${projectId}/workflow-status`);
}

export async function getLatestMlPredictionSummary(projectId: string): Promise<LatestMlPredictionSummary> {
    return authenticatedApiJson<LatestMlPredictionSummary>(`/projects/${projectId}/ml/latest`);
}

export async function getLatestProjectPredictions(projectId: string): Promise<LatestProjectPredictionResult> {
    return authenticatedApiJson<LatestProjectPredictionResult>(`/projects/${projectId}/predictions/latest`);
}

// ── Fuzzy Risk Assessment Flow ────────────────────────────────────

export async function startProjectAnalysis(projectId: string): Promise<AnalyzeStartedResponse> {
    return authenticatedApiJson<AnalyzeStartedResponse>(`/projects/${projectId}/analyze`, { method: 'POST' });
}

export async function runProjectSca(
    projectId: string,
    payload: Omit<ScaScanStartRequest, 'project_id'> = {
        language: null,
        enable_llm: true,
        llm_workers: 2,
    },
): Promise<ScaScanStartResponse> {
    return authenticatedApiJson<ScaScanStartResponse>(`/projects/${projectId}/sca/run`, {
        method: 'POST',
        body: JSON.stringify(payload),
    });
}

export async function riskAssessProject(projectId: string, scanId?: string | null): Promise<RiskAssessmentResponse> {
    const query = scanId ? `?scan_id=${encodeURIComponent(scanId)}` : '';
    return authenticatedApiJson<RiskAssessmentResponse>(`/projects/${projectId}/risk-assess${query}`, { method: 'POST' });
}

export async function getSavedRiskAssessment(projectId: string, scanId?: string | null): Promise<RiskAssessmentResponse> {
    const query = scanId ? `?scan_id=${encodeURIComponent(scanId)}` : '';
    return authenticatedApiJson<RiskAssessmentResponse>(`/projects/${projectId}/risk-assess${query}`);
}

/**
 * Polls extraction status every 3 seconds until all files are processed.
 * Calls onProgress with the latest status on each poll.
 * Resolves when completed + failed === total (and total > 0).
 */
export async function waitForExtraction(
    projectId: string,
    onProgress?: (status: ExtractionStatus) => void,
): Promise<ExtractionStatus> {
    return new Promise((resolve, reject) => {
        const interval = setInterval(async () => {
            try {
                const status = await getExtractionStatus(projectId);
                onProgress?.(status);
                if (status.total > 0 && status.completed + status.failed === status.total) {
                    clearInterval(interval);
                    resolve(status);
                }
            } catch (err) {
                clearInterval(interval);
                reject(err instanceof Error ? err : new Error(String(err)));
            }
        }, 3000);
    });
}
