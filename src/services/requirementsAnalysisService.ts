import type { RequirementsAnalysisReport } from '../types';
import { apiFetch, getApiErrorMessage, throwApiError } from './apiClient';

export async function analyzeRequirements(file: File): Promise<RequirementsAnalysisReport> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await apiFetch('/requirements/analyze', {
        method: 'POST',
        body: formData,
    }, { defaultJsonContentType: false });

    if (!res.ok) {
        if (res.status === 400) {
            let largeDocumentMessage: string | null = null;
            try {
                const errBody = await res.clone().json() as { detail?: string };
                const detail = errBody?.detail;
                if (detail && (detail.includes('too large') || detail.includes('characters') || detail.includes('800000'))) {
                    largeDocumentMessage = 'The document is too large. Please split it into smaller sections or remove excessive tables/media and try again.';
                }
            } catch {
                // Fall through to the standard API error parser.
            }
            if (largeDocumentMessage) {
                throw new Error(largeDocumentMessage);
            }
        }
        try {
            await throwApiError(res);
        } catch (err: unknown) {
            throw new Error(getApiErrorMessage(err, 'Analysis request failed.', 'requirements'));
        }
    }
    return await res.json() as RequirementsAnalysisReport;
}
