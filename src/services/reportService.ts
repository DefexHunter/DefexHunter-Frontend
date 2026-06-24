import type { ReportExportFormat } from '../types';
import { getAccessToken, refreshAccessToken } from './authService';

const viteEnv = import.meta.env as Record<string, string | undefined>;
const API_ORIGIN = viteEnv.VITE_API_BASE_URL || 'http://localhost:8000';
const BASE_URL = `${API_ORIGIN}/api/v1`;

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
    const response = await fetch(`${BASE_URL}${path}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${token}`,
            ...options.headers,
        },
    });

    if (response.status !== 401) return response;

    const refreshedToken = await refreshAccessToken();
    if (!refreshedToken) throw new Error('Session expired. Please log in again.');

    return fetch(`${BASE_URL}${path}`, {
        ...options,
        headers: {
            Authorization: `Bearer ${refreshedToken}`,
            ...options.headers,
        },
    });
}

async function parseError(response: Response): Promise<string> {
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

function getFilenameFromDisposition(disposition: string | null, fallback: string): string {
    if (!disposition) return fallback;
    const quoted = disposition.match(/filename="([^"]+)"/);
    if (quoted?.[1]) return quoted[1];
    const unquoted = disposition.match(/filename=([^;]+)/);
    return unquoted?.[1]?.trim() || fallback;
}

function getReportFilenameFallback(format: ReportExportFormat, projectName?: string | null): string {
    const rawName = projectName?.trim() || 'combined';
    const withoutUrl = rawName.replace(/^https?:\/\//i, '').replace(/^github\.com\//i, '');
    const repoName = withoutUrl.split('/').filter(Boolean).pop()?.replace(/\.git$/i, '') || withoutUrl;
    const filename = repoName.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^-+|-+$/g, '') || 'project';

    return `${filename}-report.${format}`;
}

export async function downloadCombinedReport(
    projectId: string,
    format: ReportExportFormat,
    projectName?: string | null,
): Promise<string> {
    const response = await authFetch(`/reports/projects/${projectId}/combined/export?format=${format}`);
    if (!response.ok) throw new Error(await parseError(response));

    const blob = await response.blob();
    const filename = getFilenameFromDisposition(
        response.headers.get('Content-Disposition'),
        getReportFilenameFallback(format, projectName),
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);

    return filename;
}
