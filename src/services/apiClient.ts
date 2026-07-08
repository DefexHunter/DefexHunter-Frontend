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

type ApiErrorContext =
    | 'auth'
    | 'github'
    | 'project'
    | 'metrics'
    | 'ml'
    | 'sca'
    | 'risk'
    | 'report'
    | 'requirements'
    | 'diagram'
    | 'file'
    | 'profile';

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

export function getApiErrorMessage(
    err: unknown,
    fallback: string,
    context?: ApiErrorContext,
): string {
    if (!(err instanceof ApiRequestError)) {
        return err instanceof Error ? err.message : fallback;
    }

    if (err.status === 403 && err.message.toLowerCase().includes('only public github repositories')) {
        return 'Only public GitHub repositories can be analyzed.';
    }

    const contextMessages: Partial<Record<ApiErrorContext, Partial<Record<number, string>>>> = {
        auth: {
            400: err.message,
            401: 'Your session has expired. Please sign in again.',
            409: err.message,
            422: err.message,
        },
        github: {
            400: err.message,
            401: 'Your session has expired. Please sign in again.',
            403: 'Connect GitHub before using repository features.',
            404: 'The GitHub repository or branch was not found, or you do not have access.',
            409: err.message,
            422: 'The repository owner, name, or branch contains invalid characters.',
            502: 'GitHub is temporarily unavailable or returned unexpected data. Please retry shortly.',
        },
        project: {
            400: err.message,
            401: 'Your session has expired. Please sign in again.',
            403: 'Connect GitHub before creating or refreshing projects.',
            404: 'Project not found for your account.',
            409: err.message,
            422: 'The project request is invalid. Refresh the page and try again.',
            500: 'Project setup failed unexpectedly. Please retry.',
            502: 'GitHub is temporarily unavailable or returned unexpected data. Please retry shortly.',
        },
        metrics: {
            401: 'Your session has expired. Please sign in again.',
            404: 'No metrics are available for this project yet.',
            422: 'The project id or metrics state is invalid.',
        },
        ml: {
            401: 'Your session has expired. Please sign in again.',
            404: 'No completed metrics are available for prediction yet.',
            409: 'Latest metrics are still running or out of date. Wait for extraction to finish, then retry.',
            422: 'Metrics finished, but the prediction inputs are not usable.',
            500: 'Prediction service failed while scoring this project.',
            502: 'Prediction service is temporarily unavailable. Please retry shortly.',
            503: 'Prediction service is temporarily unavailable. Please retry shortly.',
            504: 'Prediction service timed out. Please retry shortly.',
        },
        sca: {
            400: err.message,
            401: 'Your session has expired. Please sign in again.',
            404: 'Static analysis has not been started for this project yet.',
            422: 'The static analysis request is invalid.',
            500: 'Static analysis could not be scheduled. Please retry.',
            502: 'Static analysis service is temporarily unavailable. Please retry shortly.',
            503: 'Static analysis service is temporarily unavailable. Please retry shortly.',
            504: 'Static analysis service timed out. Please retry shortly.',
        },
        risk: {
            401: 'Your session has expired. Please sign in again.',
            404: 'Risk assessment needs completed metrics, prediction, and static analysis results first.',
            409: 'Required analysis is not ready or is out of date. Complete the workflow, then retry.',
            422: 'Risk assessment inputs are invalid or insufficient.',
            500: 'Risk assessment failed while computing or saving results.',
        },
        report: {
            400: 'Unsupported report format.',
            401: 'Your session has expired. Please sign in again.',
            404: 'Project not found for this report.',
            409: 'The combined report is not ready. Complete defect prediction, static analysis, and risk assessment first.',
            422: 'The project id or report format is invalid.',
        },
        requirements: {
            400: err.message,
            413: 'The uploaded document is too large.',
            422: 'Upload a supported requirements file before starting analysis.',
            429: 'Too many analysis requests. Wait a moment and retry.',
            500: 'Requirements analysis failed unexpectedly.',
            502: 'The AI response could not be used. Please retry.',
            503: 'The AI provider is temporarily unavailable. Please retry shortly.',
        },
        diagram: {
            400: err.message,
            422: err.message,
            500: 'Diagram validation failed unexpectedly.',
        },
        file: {
            400: 'The requested file path is invalid or unsafe.',
            401: 'Your session has expired. Please sign in again.',
            403: 'Connect GitHub before viewing repository files.',
            404: 'The project or file was not found.',
            422: 'The project id is invalid.',
            502: 'GitHub is temporarily unavailable. Please retry shortly.',
        },
        profile: {
            400: err.message,
            401: 'Your session has expired. Please sign in again.',
            404: err.message,
            409: err.message,
            413: 'Profile picture must be 5 MB or smaller.',
            415: 'Upload an image file.',
            422: err.message,
        },
    };

    return contextMessages[context ?? 'project']?.[err.status] ?? err.message ?? fallback;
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
