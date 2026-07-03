import type { RequirementsAnalysisReport } from '../types';
import { apiFetch, parseApiErrorMessage } from './apiClient';

function toRequirementsAnalysisErrorMessage(status: number, message: string): string {
    const normalizedMessage = message.toLowerCase();

    if (
        normalizedMessage.includes('error reading .csv')
        || normalizedMessage.includes('error tokenizing data')
        || normalizedMessage.includes('expected') && normalizedMessage.includes('fields') && normalizedMessage.includes('saw')
        || normalizedMessage.includes('csv null byte')
        || normalizedMessage.includes('invalid csv')
    ) {
        return 'Invalid file. Please upload a valid CSV requirements document.';
    }

    if (status === 413 || normalizedMessage.includes('too large') || normalizedMessage.includes('characters') || normalizedMessage.includes('800000')) {
        return 'The document is too large. Please split it into smaller sections or remove excessive tables/media and try again.';
    }

    if (status === 422) {
        return 'Upload a supported requirements file before starting analysis.';
    }

    if (status === 429) {
        return 'Too many analysis requests. Wait a moment and retry.';
    }

    if (status === 502) {
        return 'The AI response could not be used. Please retry.';
    }

    if (status === 503) {
        return 'The AI provider is temporarily unavailable. Please retry shortly.';
    }

    if (status >= 500) {
        return 'Requirements analysis failed unexpectedly.';
    }

    return message || 'Analysis request failed.';
}

export async function analyzeRequirements(file: File): Promise<RequirementsAnalysisReport> {
    const formData = new FormData();
    formData.append('file', file);

    const res = await apiFetch('/requirements/analyze', {
        method: 'POST',
        body: formData,
    }, { defaultJsonContentType: false });

    if (!res.ok) {
        const message = await parseApiErrorMessage(res);
        throw new Error(toRequirementsAnalysisErrorMessage(res.status, message));
    }
    return await res.json() as RequirementsAnalysisReport;
}
