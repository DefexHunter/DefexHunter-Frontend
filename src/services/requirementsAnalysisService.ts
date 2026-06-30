import type { RequirementsAnalysisReport } from '../types';
import { apiFetch, throwApiError } from './apiClient';

export async function analyzeRequirements(file: File): Promise<RequirementsAnalysisReport> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await apiFetch('/requirements/analyze', {
        method: 'POST',
        body: formData,
    }, { defaultJsonContentType: false });

    if (!res.ok) {
        if (res.status === 400) {
            try {
                const errBody = await res.clone().json() as { detail?: string };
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
        await throwApiError(res);
    }
    return await res.json() as RequirementsAnalysisReport;
}
