import {
    getAccessToken,
    refreshAccessToken,
} from './authService';
import type {
    MlModelInfo,
    MlPredictionResponse,
    ScaLanguagesResponse,
    ScaScanResult,
} from '../types';

const viteEnv = import.meta.env as Record<string, string | undefined>;
const API_ORIGIN = viteEnv.VITE_API_BASE_URL || 'http://localhost:8000';
const API_PREFIX = '/api/v1';
const API_BASE = `${API_ORIGIN}${API_PREFIX}`;
const SCA_DIRECT_BASE = viteEnv.VITE_SCA_BASE_URL || API_ORIGIN;
const RETRYABLE_UPSTREAM_STATUSES = new Set([502, 503, 504]);

export class ApiRequestError extends Error {
    status: number;

    constructor(message: string, status: number) {
        super(message);
        this.name = 'ApiRequestError';
        this.status = status;
    }
}

async function parseError(res: Response): Promise<{ message: string; status: number }> {
    try {
        const body = await res.json() as { detail?: unknown; error?: unknown; message?: unknown };
        const detail = body.detail ?? body.error ?? body.message;
        let msg = `Request failed (${res.status})`;
        if (Array.isArray(detail)) {
            msg = detail.map((err: unknown) => {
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
        } else if (typeof detail === 'string') {
            msg = detail;
        } else if (detail) {
            msg = JSON.stringify(detail);
        }
        return { message: msg, status: res.status };
    } catch {
        return {
            message: `Request failed (${res.status})`,
            status: res.status,
        };
    }
}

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

async function fetchWithToken(url: string, options: RequestInit, token: string | null): Promise<Response> {
    const headers = new Headers(options.headers);
    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    return fetch(url, {
        ...options,
        headers,
    });
}

async function scaRequest(path: string, options: RequestInit = {}): Promise<Response> {
    let token = getAccessToken() ?? await refreshAccessToken();
    if (!token) {
        throw new ApiRequestError('Not authenticated. Please log in.', 401);
    }

    const gatewayUrl = `${API_BASE}${path}`;
    let primaryResponse = await fetchWithToken(gatewayUrl, options, token);

    if (primaryResponse.status === 401) {
        token = await refreshAccessToken();
        if (token) {
            primaryResponse = await fetchWithToken(gatewayUrl, options, token);
        }
    }

    if (!RETRYABLE_UPSTREAM_STATUSES.has(primaryResponse.status)) {
        return primaryResponse;
    }

    const fallbackUrls = getFallbackScaUrls(path);
    for (const fallbackUrl of fallbackUrls) {
        const fallbackResponse = await fetchWithToken(fallbackUrl, options, token);
        if (fallbackResponse.status === 401) {
            const refreshed = await refreshAccessToken();
            if (!refreshed) {
                return fallbackResponse;
            }

            token = refreshed;
            const retried = await fetchWithToken(fallbackUrl, options, token);
            if (!RETRYABLE_UPSTREAM_STATUSES.has(retried.status)) {
                return retried;
            }
            continue;
        }

        if (!RETRYABLE_UPSTREAM_STATUSES.has(fallbackResponse.status)) {
            return fallbackResponse;
        }
    }

    return primaryResponse;
}

async function authRequest(path: string, options: RequestInit = {}): Promise<Response> {
    const token = getAccessToken() ?? await refreshAccessToken();
    if (!token) throw new Error('Not authenticated. Please log in.');

    const res = await fetch(`${API_BASE}${path}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(options.headers ?? {}),
        },
    });

    if (res.status !== 401) return res;

    const newToken = await refreshAccessToken();
    if (!newToken) throw new Error('Session expired. Please log in again.');

    return fetch(`${API_BASE}${path}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${newToken}`,
            ...(options.headers ?? {}),
        },
    });
}

async function jsonRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
    const res = await fetch(`${API_BASE}${path}`, options);
    if (!res.ok) {
        const apiError = await parseError(res);
        throw new ApiRequestError(apiError.message, apiError.status);
    }
    return await res.json() as T;
}

async function scaJsonRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
    const res = await scaRequest(path, options);
    if (!res.ok) {
        const apiError = await parseError(res);
        throw new ApiRequestError(apiError.message, apiError.status);
    }
    return await res.json() as T;
}

export async function listScaLanguages(): Promise<ScaLanguagesResponse> {
    return scaJsonRequest<ScaLanguagesResponse>('/sca/languages');
}

export async function getLatestScan(projectId: string): Promise<ScaScanResult | null> {
    const res = await authRequest(`/projects/${encodeURIComponent(projectId)}/sca/latest`);
    if (res.status === 404) return null;
    if (!res.ok) {
        const apiError = await parseError(res);
        throw new ApiRequestError(apiError.message, apiError.status);
    }
    return await res.json() as ScaScanResult;
}

export async function getModelInfo(): Promise<MlModelInfo> {
    return jsonRequest<MlModelInfo>('/ml/model/info');
}

export async function predictProject(projectId: string): Promise<MlPredictionResponse> {
    const res = await authRequest(`/projects/${encodeURIComponent(projectId)}/predict`, {
        method: 'POST',
    });

    if (!res.ok) {
        const apiError = await parseError(res);
        throw new ApiRequestError(apiError.message, apiError.status);
    }
    const data = await res.json() as MlPredictionResponse;
    if (data && Array.isArray(data.predictions)) {
        data.predictions = data.predictions.map((p) => ({
            ...p,
            defect_probability: p.is_defective ? p.defect_probability : 1.0 - p.defect_probability,
        }));
    }
    return data;
}
