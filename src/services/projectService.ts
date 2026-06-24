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
import { getAccessToken, refreshAccessToken } from './authService';

const viteEnv = import.meta.env as Record<string, string | undefined>;
const API_ORIGIN = viteEnv.VITE_API_BASE_URL || 'http://localhost:8000';
const BASE_URL = `${API_ORIGIN}/api/v1`;

// ── Helpers ───────────────────────────────────────────────────────

async function getValidToken(): Promise<string> {
    let token = getAccessToken();
    if (!token) {
        token = await refreshAccessToken();
    }
    if (!token) throw new Error('Not authenticated. Please log in.');
    return token;
}

async function authFetch(path: string, options: RequestInit = {}): Promise<Response> {
    const token = await getValidToken();
    const res = await fetch(`${BASE_URL}${path}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
            ...options.headers,
        },
    });

    // If 401 try token refresh once
    if (res.status === 401) {
        const newToken = await refreshAccessToken();
        if (!newToken) throw new Error('Session expired. Please log in again.');
        return fetch(`${BASE_URL}${path}`, {
            ...options,
            headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${newToken}`,
                ...options.headers,
            },
        });
    }

    return res;
}

async function parseError(res: Response): Promise<string> {
    try {
        const body = await res.json() as { detail?: unknown; error?: unknown; message?: unknown };
        const detail = body.detail ?? body.error ?? body.message;
        if (Array.isArray(detail)) {
            return detail.map((err: unknown) => {
                if (typeof err === 'string') return err;
                if (typeof err === 'number' || typeof err === 'boolean') return String(err);
                if (err && typeof err === 'object') {
                    const e = err as Record<string, unknown>;
                    if (typeof e.msg === 'string') return e.msg;
                    if (typeof e.message === 'string') return e.message;
                    return JSON.stringify(err);
                }
                return 'An error occurred';
            }).join('\n');
        }
        if (typeof detail === 'string') return detail;
        if (detail) return JSON.stringify(detail);
        return `Request failed (${res.status})`;
    } catch {
        return `Request failed (${res.status})`;
    }
}

// ── GitHub Helper Endpoints ───────────────────────────────────────

export async function listGitHubRepos(): Promise<GitHubRepo[]> {
    const res = await authFetch('/projects/github/repos');
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as GitHubRepo[];
}

export async function listGitHubBranches(owner: string, repo: string): Promise<GitHubBranch[]> {
    const res = await authFetch(`/projects/github/repos/${owner}/${repo}/branches`);
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as GitHubBranch[];
}

// ── Project CRUD ──────────────────────────────────────────────────

export async function listProjects(): Promise<ApiProject[]> {
    const res = await authFetch('/projects');
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as ApiProject[];
}

export async function getProject(projectId: string): Promise<ApiProject> {
    const res = await authFetch(`/projects/${projectId}`);
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as ApiProject;
}

export async function createProject(data: ApiProjectCreate): Promise<ApiProject> {
    const res = await authFetch('/projects', {
        method: 'POST',
        body: JSON.stringify(data),
    });
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as ApiProject;
}

export async function deleteProject(projectId: string): Promise<void> {
    const res = await authFetch(`/projects/${projectId}`, { method: 'DELETE' });
    if (!res.ok && res.status !== 204) throw new Error(await parseError(res));
}

// ── Metrics Endpoints ─────────────────────────────────────────────

export async function getProjectMetrics(projectId: string): Promise<FileMetrics[]> {
    const res = await authFetch(`/projects/${projectId}/metrics`);
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as FileMetrics[];
}

export async function getProjectFile(projectId: string, filePath: string): Promise<ProjectFileContent> {
    const encodedPath = filePath
        .split('/')
        .map((part) => encodeURIComponent(part))
        .join('/');
    const res = await authFetch(`/projects/${projectId}/files/${encodedPath}`);
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as ProjectFileContent;
}

export async function getExtractionStatus(projectId: string): Promise<ExtractionStatus> {
    const res = await authFetch(`/projects/${projectId}/metrics/status`);
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as ExtractionStatus;
}

export async function triggerExtraction(projectId: string): Promise<{ message: string; project_id: string }> {
    const res = await authFetch(`/projects/${projectId}/metrics/extract`, { method: 'POST' });
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as { message: string; project_id: string };
}

export async function getProjectModuleStatus(
    projectId: string,
    module: 'metrics' | 'ml' | 'sca' | 'analysis',
): Promise<ProjectAnalysisStatusResponse> {
    const res = await authFetch(`/projects/${projectId}/status/${module}`);
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as ProjectAnalysisStatusResponse;
}

export async function getLatestProjectCommit(projectId: string): Promise<LatestCommitResponse> {
    const res = await authFetch(`/projects/${projectId}/latest-commit`);
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as LatestCommitResponse;
}

// ── Dashboard / Workflow Status Endpoints ─────────────────────────

export async function getDashboardProjects(): Promise<DashboardProjectsResponse> {
    const res = await authFetch('/dashboard/projects');
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as DashboardProjectsResponse;
}

export async function getProjectWorkflowStatus(projectId: string): Promise<DashboardProjectSummary> {
    const res = await authFetch(`/projects/${projectId}/workflow-status`);
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as DashboardProjectSummary;
}

export async function getLatestMlPredictionSummary(projectId: string): Promise<LatestMlPredictionSummary> {
    const res = await authFetch(`/projects/${projectId}/ml/latest`);
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as LatestMlPredictionSummary;
}

export async function getLatestProjectPredictions(projectId: string): Promise<LatestProjectPredictionResult> {
    const res = await authFetch(`/projects/${projectId}/predictions/latest`);
    if (!res.ok) throw new Error(await parseError(res));
    const data = await res.json() as LatestProjectPredictionResult;
    if (data && Array.isArray(data.predictions)) {
        data.predictions = data.predictions.map((p) => ({
            ...p,
            defect_probability: p.is_defective ? p.defect_probability : 1.0 - p.defect_probability,
        }));
    }
    return data;
}

// ── Fuzzy Risk Assessment Flow ────────────────────────────────────

export async function startProjectAnalysis(projectId: string): Promise<AnalyzeStartedResponse> {
    const res = await authFetch(`/projects/${projectId}/analyze`, { method: 'POST' });
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as AnalyzeStartedResponse;
}

export async function runProjectSca(
    projectId: string,
    payload: Omit<ScaScanStartRequest, 'project_id'> = {
        language: null,
        enable_llm: true,
        llm_workers: 2,
    },
): Promise<ScaScanStartResponse> {
    const res = await authFetch(`/projects/${projectId}/sca/run`, {
        method: 'POST',
        body: JSON.stringify(payload),
    });
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as ScaScanStartResponse;
}

export async function riskAssessProject(projectId: string, scanId?: string | null): Promise<RiskAssessmentResponse> {
    const query = scanId ? `?scan_id=${encodeURIComponent(scanId)}` : '';
    const res = await authFetch(`/projects/${projectId}/risk-assess${query}`, { method: 'POST' });
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as RiskAssessmentResponse;
}

export async function getSavedRiskAssessment(projectId: string, scanId?: string | null): Promise<RiskAssessmentResponse> {
    const query = scanId ? `?scan_id=${encodeURIComponent(scanId)}` : '';
    const res = await authFetch(`/projects/${projectId}/risk-assess${query}`);
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as RiskAssessmentResponse;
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
