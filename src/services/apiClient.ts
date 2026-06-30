import type { RefreshResponse } from '../types';

const viteEnv = import.meta.env as Record<string, string | undefined>;

export const API_ORIGIN = viteEnv.VITE_API_BASE_URL || 'http://localhost:8000';
export const API_PREFIX = '/api/v1';
export const API_BASE_URL = `${API_ORIGIN}${API_PREFIX}`;
export const SESSION_TERMINATED_EVENT = 'defexhunter:session-terminated';

export class ApiRequestError extends Error {
    status: number;

    constructor(message: string, status: number) {
        super(message);
        this.name = 'ApiRequestError';
        this.status = status;
    }
}

export function getApiUrl(path: string): string {
    return `${API_BASE_URL}${path}`;
}

export function getAccessToken(): string | null {
    return localStorage.getItem('access_token');
}

export function setAccessToken(token: string | null): void {
    if (token) {
        localStorage.setItem('access_token', token);
    } else {
        localStorage.removeItem('access_token');
    }
}

export function getRefreshToken(): string | null {
    return localStorage.getItem('refresh_token');
}

export function setRefreshToken(token: string | null): void {
    if (token) {
        localStorage.setItem('refresh_token', token);
    } else {
        localStorage.removeItem('refresh_token');
    }
}

function notifySessionTerminated(message = 'Your session ended because your sign-in token is no longer valid. This can happen if you signed in from another browser or your account session was reset.'): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent<{ message: string }>(SESSION_TERMINATED_EVENT, {
        detail: { message },
    }));
}

export async function parseApiErrorMessage(response: Response): Promise<string> {
    if (response.status === 413) {
        return 'File is too large (maximum size 5MB).';
    }

    try {
        const body = await response.json() as { detail?: unknown; error?: unknown; message?: unknown };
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
        return `Request failed (${response.status})`;
    } catch {
        return `Request failed (${response.status})`;
    }
}

export async function throwApiError(response: Response): Promise<never> {
    throw new ApiRequestError(await parseApiErrorMessage(response), response.status);
}

export async function refreshAccessToken(): Promise<string | null> {
    const refreshToken = getRefreshToken();
    if (!refreshToken) return null;

    const response = await fetch(getApiUrl('/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken }),
    });

    if (!response.ok) {
        setRefreshToken(null);
        setAccessToken(null);
        notifySessionTerminated();
        return null;
    }

    const data = await response.json() as RefreshResponse;
    setAccessToken(data.access_token);
    return data.access_token;
}

function buildHeaders(
    options: RequestInit,
    token: string | null,
    defaultJsonContentType: boolean,
): Headers {
    const headers = new Headers(options.headers);
    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    const body = options.body;
    if (defaultJsonContentType && body !== undefined && !(body instanceof FormData) && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
    }

    return headers;
}

export async function apiFetch(
    path: string,
    options: RequestInit = {},
    config: { defaultJsonContentType?: boolean } = {},
): Promise<Response> {
    const defaultJsonContentType = config.defaultJsonContentType ?? true;
    return fetch(getApiUrl(path), {
        ...options,
        headers: buildHeaders(options, null, defaultJsonContentType),
    });
}

export async function authenticatedUrlFetch(
    url: string,
    options: RequestInit = {},
    config: { defaultJsonContentType?: boolean } = {},
): Promise<Response> {
    let token = getAccessToken() ?? await refreshAccessToken();
    if (!token) {
        throw new ApiRequestError('Not authenticated. Please log in.', 401);
    }

    const defaultJsonContentType = config.defaultJsonContentType ?? true;
    let response = await fetch(url, {
        ...options,
        headers: buildHeaders(options, token, defaultJsonContentType),
    });

    if (response.status !== 401) return response;

    token = await refreshAccessToken();
    if (!token) {
        throw new ApiRequestError('Session expired. Please log in again.', 401);
    }

    response = await fetch(url, {
        ...options,
        headers: buildHeaders(options, token, defaultJsonContentType),
    });

    return response;
}

export function authenticatedApiFetch(
    path: string,
    options: RequestInit = {},
    config: { defaultJsonContentType?: boolean } = {},
): Promise<Response> {
    return authenticatedUrlFetch(getApiUrl(path), options, config);
}

export async function optionalAuthenticatedApiFetch(
    path: string,
    options: RequestInit = {},
    config: { defaultJsonContentType?: boolean } = {},
): Promise<Response> {
    let token = getAccessToken() ?? await refreshAccessToken();
    const defaultJsonContentType = config.defaultJsonContentType ?? true;

    let response = await fetch(getApiUrl(path), {
        ...options,
        headers: buildHeaders(options, token, defaultJsonContentType),
    });

    if (response.status !== 401) return response;

    token = await refreshAccessToken();
    if (!token) return response;

    response = await fetch(getApiUrl(path), {
        ...options,
        headers: buildHeaders(options, token, defaultJsonContentType),
    });

    return response;
}

export async function apiJson<T>(path: string, options: RequestInit = {}): Promise<T> {
    const response = await apiFetch(path, options);
    if (!response.ok) await throwApiError(response);
    return await response.json() as T;
}

export async function authenticatedApiJson<T>(
    path: string,
    options: RequestInit = {},
    config: { defaultJsonContentType?: boolean } = {},
): Promise<T> {
    const response = await authenticatedApiFetch(path, options, config);
    if (!response.ok) await throwApiError(response);
    return await response.json() as T;
}
