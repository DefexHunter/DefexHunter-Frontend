import type {
    DiagramSupportedResponse,
    DiagramValidationRequest,
    DiagramValidationResponse,
} from '../types';
import { getApiErrorMessage, optionalAuthenticatedApiFetch, throwApiError } from './apiClient';

export async function validateDiagram(payload: DiagramValidationRequest): Promise<DiagramValidationResponse> {
    const formData = new FormData();
    formData.append('diagram_file', payload.diagram_file);
    if (payload.diagram_name) formData.append('diagram_name', payload.diagram_name);
    if (payload.format) formData.append('format', payload.format);
    if (payload.diagram_type) formData.append('diagram_type', payload.diagram_type);

    const res = await optionalAuthenticatedApiFetch('/diagram-validation/validate', {
        method: 'POST',
        body: formData,
    }, { defaultJsonContentType: false });

    if (!res.ok) {
        try {
            await throwApiError(res);
        } catch (err: unknown) {
            throw new Error(getApiErrorMessage(err, 'Validation request failed.', 'diagram'));
        }
    }
    return await res.json() as DiagramValidationResponse;
}

export async function getSupportedDiagramFormats(): Promise<DiagramSupportedResponse> {
    const res = await optionalAuthenticatedApiFetch('/diagram-validation/supported');
    if (!res.ok) {
        try {
            await throwApiError(res);
        } catch (err: unknown) {
            throw new Error(getApiErrorMessage(err, 'Failed to load supported diagram formats.', 'diagram'));
        }
    }
    return await res.json() as DiagramSupportedResponse;
}
