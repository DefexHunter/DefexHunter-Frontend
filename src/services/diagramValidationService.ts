import { getAccessToken, refreshAccessToken } from './authService';
import type {
    DiagramSupportedResponse,
    DiagramValidationHealth,
    DiagramValidationRequest,
    DiagramValidationResponse,
} from '../types';

const viteEnv = import.meta.env as Record<string, string | undefined>;
const API_ORIGIN = viteEnv.VITE_API_BASE_URL ?? 'http://localhost:8000';
const DVS_BASE = `${API_ORIGIN}/api/v1/diagram-validation`;

async function parseError(res: Response): Promise<string> {
    try {
        const body = await res.json() as { detail?: string; error?: string; message?: string };
        return body.detail ?? body.error ?? body.message ?? `Request failed (${res.status})`;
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
    const res = await authOptionalRequest('/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
    });

    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as DiagramValidationResponse;
}

export async function getSupportedDiagramFormats(): Promise<DiagramSupportedResponse> {
    const res = await authOptionalRequest('/supported');
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as DiagramSupportedResponse;
}

export async function getDiagramValidationHealth(): Promise<DiagramValidationHealth> {
    const res = await authOptionalRequest('/health');
    if (!res.ok) throw new Error(await parseError(res));
    return await res.json() as DiagramValidationHealth;
}

