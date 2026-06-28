import type { RequirementsAnalysisReport } from '../types';

const viteEnv = import.meta.env as Record<string, string | undefined>;
const API_ORIGIN = viteEnv.VITE_API_BASE_URL || 'http://localhost:8000';
const REQUIREMENTS_BASE = `${API_ORIGIN}/api/v1/requirements`;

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

export async function analyzeRequirements(file: File): Promise<RequirementsAnalysisReport> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await fetch(`${REQUIREMENTS_BASE}/analyze`, {
        method: 'POST',
        body: formData,
    });

    if (!res.ok) {
        if (res.status === 400) {
            try {
                const errBody = await res.json() as { detail?: string };
                const detail = errBody?.detail;
                if (detail && (detail.includes('too large') || detail.includes('characters') || detail.includes('800000'))) {
                    throw new Error("The document is too large. Please split it into smaller sections or remove excessive tables/media and try again.");
                }
            } catch (jsonErr) {
                if (jsonErr instanceof Error && jsonErr.message.includes('too large')) {
                    throw jsonErr;
                }
            }
        }
        throw new Error(await parseError(res));
    }
    return await res.json() as RequirementsAnalysisReport;
}
