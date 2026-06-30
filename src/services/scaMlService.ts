import type {
    MlModelInfo,
    MlPredictionResponse,
    ScaLanguagesResponse,
    ScaScanResult,
} from '../types';
import {
    API_ORIGIN,
    ApiRequestError,
    apiJson,
    authenticatedApiFetch,
    authenticatedUrlFetch,
    throwApiError,
} from './apiClient';

const viteEnv = import.meta.env as Record<string, string | undefined>;
const SCA_DIRECT_BASE = viteEnv.VITE_SCA_BASE_URL || API_ORIGIN;
const RETRYABLE_UPSTREAM_STATUSES = new Set([502, 503, 504]);

export { ApiRequestError };

function stripTrailingSlash(value: string): string {
    return value.endsWith('/') ? value.slice(0, -1) : value;
}

function getFallbackScaUrls(path: string): string[] {
    const base = stripTrailingSlash(SCA_DIRECT_BASE);
    const withoutScaPrefix = path.startsWith('/sca/') ? path.slice(4) : path;

    return Array.from(new Set([
        `${base}${path}`,
        `${base}/api/v1${path}`,
        `${base}/api/v1/sca${withoutScaPrefix}`,
        `${base}${withoutScaPrefix}`,
    ]));
}

async function scaRequest(path: string, options: RequestInit = {}): Promise<Response> {
    const primaryResponse = await authenticatedApiFetch(path, options);

    if (!RETRYABLE_UPSTREAM_STATUSES.has(primaryResponse.status)) {
        return primaryResponse;
    }

    const fallbackUrls = getFallbackScaUrls(path);
    for (const fallbackUrl of fallbackUrls) {
        const fallbackResponse = await authenticatedUrlFetch(fallbackUrl, options);
        if (!RETRYABLE_UPSTREAM_STATUSES.has(fallbackResponse.status)) {
            return fallbackResponse;
        }
    }

    return primaryResponse;
}

async function scaJsonRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
    const res = await scaRequest(path, options);
    if (!res.ok) await throwApiError(res);
    return await res.json() as T;
}

export async function listScaLanguages(): Promise<ScaLanguagesResponse> {
    return scaJsonRequest<ScaLanguagesResponse>('/sca/languages');
}

export async function getLatestScan(projectId: string): Promise<ScaScanResult | null> {
    const res = await authenticatedApiFetch(`/projects/${encodeURIComponent(projectId)}/sca/latest`);
    if (res.status === 404) return null;
    if (!res.ok) await throwApiError(res);
    return await res.json() as ScaScanResult;
}

export async function getModelInfo(): Promise<MlModelInfo> {
    return apiJson<MlModelInfo>('/ml/model/info');
}

export async function predictProject(projectId: string): Promise<MlPredictionResponse> {
    const res = await authenticatedApiFetch(`/projects/${encodeURIComponent(projectId)}/predict`, {
        method: 'POST',
    });

    if (!res.ok) await throwApiError(res);
    return await res.json() as MlPredictionResponse;
}
