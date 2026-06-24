import { getAccessToken, refreshAccessToken } from './authService';
import type {
    DiagramSupportedResponse,
    DiagramValidationRequest,
    DiagramValidationResponse,
} from '../types';

const viteEnv = import.meta.env as Record<string, string | undefined>;
const API_ORIGIN = viteEnv.VITE_API_BASE_URL || 'http://localhost:8000';
const DVS_BASE = `${API_ORIGIN}/api/v1/diagram-validation`;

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

async function tokenOrNull(): Promise<string | null> {
    const current = getAccessToken();
    if (current) return current;
    return refreshAccessToken();
}

async function authOptionalRequest(path: string, options: RequestInit = {}): Promise<Response> {
    let token = await tokenOrNull();

    const headers = new Headers(options.headers);
    if (token) {
        headers.set('Authorization', `Bearer ${token}`);
    }

    let res = await fetch(`${DVS_BASE}${path}`, {
        ...options,
        headers,
    });

    if (res.status !== 401) return res;

    token = await refreshAccessToken();
    if (!token) return res;

    headers.set('Authorization', `Bearer ${token}`);
    res = await fetch(`${DVS_BASE}${path}`, {
        ...options,
        headers,
    });

    return res;
}

export async function validateDiagram(payload: DiagramValidationRequest): Promise<DiagramValidationResponse> {
    const formData = new FormData();
    formData.append('diagram_file', payload.diagram_file);
    if (payload.diagram_name) formData.append('diagram_name', payload.diagram_name);
    if (payload.format) formData.append('format', payload.format);
    if (payload.diagram_type) formData.append('diagram_type', payload.diagram_type);

    const res = await authOptionalRequest('/validate', {
        method: 'POST',
        body: formData,
    });

    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as DiagramValidationResponse;
}

export async function getSupportedDiagramFormats(): Promise<DiagramSupportedResponse> {
    const res = await authOptionalRequest('/supported');
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as DiagramSupportedResponse;
}
